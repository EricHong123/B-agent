// 原生壳 ↔ H5 桥接层（PRD §2.3 桥接表）
//
// 三个原生插件（plugins/ 目录，Capacitor 本地插件）：
//   @lezhi/usage-guard  时长/宵禁强制拦截（原生计量 + BlockingActivity 硬拦截）
//   @lezhi/iap          Google Play 应用内购买（仅家长端调用）
//   @lezhi/push         FCM 推送（仅家长端订阅）
//
// 所有方法在浏览器环境（本原型/实时预览）自动降级为 no-op 或 Web 等价实现，
// 因此 Web 构建无需任何条件编译。
import { Capacitor, registerPlugin } from '@capacitor/core'
import type { Controls } from '../store'

export const isNative = Capacitor.isNativePlatform()

// ---------------------------------------------------------------------------
// usage-guard：时长/宵禁硬管控
// ---------------------------------------------------------------------------

export interface UsageAccess {
  allowed: boolean
  reason: '' | 'curfew' | 'daily'
  usedSec: number
  remainingDailySec: number
  remainingSessionSec: number
}

interface UsageGuardApi {
  syncSettings(s: Record<string, unknown>): Promise<{ ok: boolean }>
  checkAccess(): Promise<UsageAccess>
  endSession(): Promise<{ ok: boolean }>
  resetToday(): Promise<void>
  addListener(event: 'usageGuardEvent', cb: (e: { type: string; reason?: string }) => void): Promise<{ remove: () => void }>
}

let usageGuard: UsageGuardApi | null = null
function guardApi(): UsageGuardApi | null {
  if (!isNative) return null
  if (!usageGuard) usageGuard = registerPlugin<UsageGuardApi>('LezhiUsageGuard')
  return usageGuard
}

/** 家长端 P05 参数实时下发原生（变更留痕在 H5 侧 controlLog）。 */
export async function syncControls(c: Controls): Promise<void> {
  const api = guardApi()
  if (!api) return
  const k = c.demoMode ? 0.1 : 1
  try {
    await api.syncSettings({
      sessionLimitSec: Math.max(30, c.sessionLimitMin * 60 * k),
      dailyLimitSec: Math.max(60, c.dailyLimitMin * 60 * k),
      eyeCareMin: Math.max(30, c.eyeCareMin * 60 * k),
      curfewEnabled: c.curfewEnabled,
      curfewStart: c.curfewStart,
      curfewEnd: c.curfewEnd,
      demoMode: c.demoMode
    })
  } catch {
    /* 插件未注册（纯 Web）时静默 */
  }
}

/** 启动/恢复前台时查询准入状态（原生侧为权威值）。 */
export async function checkAccess(): Promise<UsageAccess | null> {
  const api = guardApi()
  if (!api) return null
  try {
    return await api.checkAccess()
  } catch {
    return null
  }
}

/** G03 强制休息结束后重置原生会话计时。 */
export async function nativeEndSession(): Promise<void> {
  const api = guardApi()
  if (!api) return
  try { await api.endSession() } catch { /* noop */ }
}

/** 演示模式重置今日时长（同步原生侧）。 */
export async function nativeResetToday(): Promise<void> {
  const api = guardApi()
  if (!api) return
  try { await api.resetToday() } catch { /* noop */ }
}

/** 订阅原生拦截事件（BlockingActivity 拉起时同步通知 H5 展示文案）。 */
export function onGuardEvent(cb: (e: { type: string; reason?: string }) => void): () => void {
  const api = guardApi()
  let handle: { remove: () => void } | null = null
  if (api) {
    api.addListener('usageGuardEvent', cb)
      .then((h) => { handle = h })
      .catch(() => { /* noop */ })
  }
  return () => { try { handle?.remove() } catch { /* noop */ } }
}

// ---------------------------------------------------------------------------
// iap：Google Play 应用内购买（仅家长端；儿童端零支付入口为合规红线）
// ---------------------------------------------------------------------------

export interface IapProduct { id: string; title: string; price: string; currency: string }
export interface IapResult {
  status: 'purchased' | 'pending' | 'cancelled' | 'error' | 'unavailable'
  productId?: string
  orderId?: string
  purchaseToken?: string
  message?: string
}

interface IapApi {
  isAvailable(): Promise<{ available: boolean; reason?: string }>
  getProducts(opts: { ids: string[] }): Promise<{ products: IapProduct[] }>
  purchase(opts: { productId: string }): Promise<IapResult>
  queryPurchases(): Promise<{ ok: boolean }>
}

let iap: IapApi | null = null
function iapApi(): IapApi | null {
  if (!isNative) return null
  if (!iap) iap = registerPlugin<IapApi>('LezhiIap')
  return iap
}

export async function iapAvailable(): Promise<boolean> {
  const api = iapApi()
  if (!api) return false
  try {
    const r = await api.isAvailable()
    return !!r.available
  } catch {
    return false
  }
}

/** 先查商品（原生侧需要商品缓存），再发起购买。 */
export async function iapProducts(ids: string[]): Promise<IapProduct[]> {
  const api = iapApi()
  if (!api) return []
  try {
    const r = await api.getProducts({ ids })
    return r.products || []
  } catch {
    return []
  }
}

export async function iapPurchase(productId: string): Promise<IapResult> {
  const api = iapApi()
  if (!api) return { status: 'unavailable' }
  try {
    return await api.purchase({ productId })
  } catch (e: any) {
    return { status: 'error', message: String(e?.message || e) }
  }
}

// ---------------------------------------------------------------------------
// push：FCM 推送（仅家长端；浏览器降级为 Notification API 演示）
// ---------------------------------------------------------------------------

export interface PushEnableResult {
  available: boolean
  granted: boolean
  token?: string
  reason?: string
}

interface PushApi {
  ensurePermissions(): Promise<{ granted: boolean }>
  getToken(): Promise<{ available?: boolean; token?: string; reason?: string }>
  deleteToken(): Promise<{ ok: boolean }>
  addListener(event: 'pushReceived', cb: (m: { title: string; body: string; tag?: string }) => void): Promise<{ remove: () => void }>
}

let push: PushApi | null = null
function pushApi(): PushApi | null {
  if (!isNative) return null
  if (!push) push = registerPlugin<PushApi>('LezhiPush')
  return push
}

export async function pushEnable(): Promise<PushEnableResult> {
  if (!isNative) {
    if (typeof Notification === 'undefined') return { available: false, granted: false, reason: 'unsupported' }
    let perm = Notification.permission
    if (perm !== 'granted') perm = await Notification.requestPermission()
    const granted = perm === 'granted'
    return { available: true, granted, token: granted ? 'web-demo-channel' : undefined, reason: granted ? '' : 'denied' }
  }
  const api = pushApi()
  if (!api) return { available: false, granted: false }
  try {
    const p = await api.ensurePermissions()
    if (!p.granted) return { available: true, granted: false, reason: 'denied' }
    const t = await api.getToken()
    return { available: !!t.available, granted: true, token: t.token, reason: t.reason }
  } catch {
    return { available: false, granted: false, reason: 'unavailable' }
  }
}

export async function pushDisable(): Promise<void> {
  const api = pushApi()
  if (!api) return
  try { await api.deleteToken() } catch { /* noop */ }
}

/** 订阅 FCM 消息（原生）。返回取消订阅函数；浏览器返回 null。 */
export function onPushMessage(cb: (m: { title: string; body: string }) => void): (() => void) | null {
  const api = pushApi()
  if (!api) return null
  let handle: { remove: () => void } | null = null
  api.addListener('pushReceived', cb)
    .then((h) => { handle = h })
    .catch(() => { /* noop */ })
  return () => { try { handle?.remove() } catch { /* noop */ } }
}

/** 浏览器演示通道：授权后发一条系统通知（模拟 FCM 载荷渲染效果）。 */
export function demoNotify(title: string, body: string): void {
  if (isNative || typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  try {
    new Notification(title, { body, icon: '/icons/icon-192.png' })
  } catch { /* noop */ }
}