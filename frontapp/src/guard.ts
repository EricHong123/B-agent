import { reactive } from 'vue'
import { store, ensureDailyRoll } from './store'
import { isNative, syncControls as syncNativeControls, nativeEndSession, nativeResetToday } from './native/bridge'
import { track, EV } from './track'

// 模拟「原生壳」的时长管控（PRD §3.1）：
// 生产实现应由原生层保障（Unity 崩溃/被杀仍计费拦截）；原型用全局 interval 模拟。
export const guard = reactive({
  sessionSec: 0,
  sessionLimitSec: 1200,
  dayLimitSec: 2400,
  lock: null as null | 'session' | 'daily' | 'curfew',
  eyeCare: false,
  eyeCountdown: 0
})

let started = false
let eyeSec = 0
let timer: number | null = null

function limits() {
  const c = store.controls
  // 演示倍率仅开发环境生效（正式构建 demoMode 已被 store 强制为 false，双保险）
  const k = c.demoMode && import.meta.env.DEV ? 0.1 : 1
  return {
    session: Math.max(30, c.sessionLimitMin * 60 * k),
    day: Math.max(60, c.dailyLimitMin * 60 * k),
    eye: Math.max(30, c.eyeCareMin * 60 * k)
  }
}

function inCurfew(): boolean {
  const c = store.controls
  if (!c.curfewEnabled) return false
  if (c.demoMode && import.meta.env.DEV) return false
  const now = new Date()
  const hm = now.getHours() * 60 + now.getMinutes()
  const [sh, sm] = c.curfewStart.split(':').map(Number)
  const [eh, em] = c.curfewEnd.split(':').map(Number)
  return hm < sh * 60 + sm || hm >= eh * 60 + em
}

function tick(): void {
  ensureDailyRoll()
  const L = limits()
  guard.sessionLimitSec = L.session
  guard.dayLimitSec = L.day
  const counting = store.currentSide === 'kid' && document.visibilityState === 'visible' && !guard.lock
  if (!counting) return
  guard.sessionSec += 1
  store.daily.usedSec += 1
  eyeSec += 1
  const prevLock = guard.lock
  if (inCurfew()) {
    guard.lock = 'curfew'
  } else if (store.daily.usedSec >= L.day) {
    guard.lock = 'daily'
  } else if (guard.sessionSec >= L.session) {
    guard.lock = 'session'
  } else if (!guard.eyeCare && eyeSec >= L.eye) {
    guard.eyeCare = true
    guard.eyeCountdown = store.controls.demoMode && import.meta.env.DEV ? 5 : 20
    track(EV.timeLimitHit, { type: 'eye_care' })
  }
  if (!prevLock && guard.lock) track(EV.timeLimitHit, { type: guard.lock })
  if (guard.eyeCare) {
    guard.eyeCountdown -= 1
    if (guard.eyeCountdown <= 0) {
      guard.eyeCare = false
      eyeSec = 0
    }
  }
}

export function startGuard(): void {
  if (started) return
  started = true
  // 原生壳：把管控参数下发到原生插件（P05 实时下发；原生侧独立计量与硬拦截）
  if (isNative) syncNativeControls(store.controls)
  timer = window.setInterval(tick, 1000)
  document.addEventListener('visibilitychange', tick)
}

export function endSession(): void {
  if (isNative) nativeEndSession()
  guard.sessionSec = 0
  eyeSec = 0
  store.daily.sessions += 1
  const L = limits()
  guard.lock = store.daily.usedSec >= L.day ? 'daily' : null
}

export function dismissEyeCare(): void {
  guard.eyeCare = false
  eyeSec = 0
}

export function demoResetToday(): void {
  if (isNative) nativeResetToday()
  store.daily.usedSec = 0
  guard.sessionSec = 0
  eyeSec = 0
  guard.lock = null
}
