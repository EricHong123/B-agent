<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { store, uid, nowIso, toast } from '../../store'
import { submitTrainingResult } from '../../api'
import { CONFIG } from '../../data/config'
import { SKIN_THEME } from '../../data/shop'
import { sfx, speak } from '../../voice'
import { isMember } from '../../logic'
import { track, EV } from '../../track'
import { backendOnline, apiCall } from '../../backendClient'
import UnlockGate from '../../components/UnlockGate.vue'

const gate = ref<'' | 'daily' | 'member'>('')
const member = computed(() => isMember())
// 免费额度：每日 1 次专注训练（含热身；PRD §6.3）
const freeQuotaHit = () => task === 'free' && !isMember() && store.daily.trainsDone >= CONFIG.freeTier.trainsPerDay

const route = useRoute()
const router = useRouter()
const task = (route.query.task as string) || 'free' // free | assessment | warmup
const step = (route.query.step as string) || ''
const tab = ref<'spotdiff' | 'tracking'>((route.query.tab as string) === 'tracking' ? 'tracking' : 'spotdiff')

const THEMES: Record<string, string[]> = {
  orchard: ['🍎', '🍐', '🍇', '🍊', '🍓', '🌽', '🥕', '🍑', '🌻', '🐝', '🦋', '🐌', '🍄', '🌳', '🧺', '🐞'],
  space: ['🚀', '🪐', '⭐', '🌙', '☄️', '🛸', '👽', '🌍', '🔭', '🛰️', '✨', '🌠', '🧑‍🚀', '🌞', '🪀', '🌌'],
  sea: ['🐠', '🐙', '🦀', '🐢', '🐬', '🐡', '🦈', '🐳', '🪸', '🐚', '🦑', '🐟', '🌊', '⚓', '🧜', '🐋'],
  jungle: ['🦁', '🐯', '🐵', '🦒', '🐘', '🦓', '🦜', '🐍', '🌴', '🍌', '🦋', '🐒', '🌺', '🥥', '🐆', '🦧']
}
const THEME_NAMES: Record<string, string> = { orchard: '果园', space: '太空', sea: '海底', jungle: '丛林' }

function currentTheme(): string {
  const eq = store.equipped['skin']
  return (eq && SKIN_THEME[eq]) || 'orchard'
}

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t
  }
  return arr
}

async function handleAfterSubmit(res: any, praise: string) {
  if (task === 'assessment') {
    if (step && !store.assessmentProgress.includes(step)) store.assessmentProgress.push(step)
    router.replace('/kid/assessment')
    return
  }
  if (praise) speak(praise)
  if (res && res.queued) toast('网络恢复后成绩会自动同步')
  else if (res) {
    if (res.coins) toast(`+${res.coins} 乐智币 🪙`)
    if (res.newBadges && res.newBadges.length) toast(`🏅 新徽章：${res.newBadges.map((b: any) => b.name).join('、')}`)
  }
}

// ================= 找不同 =================
const left = ref<string[]>([])
const right = ref<string[]>([])
const diffs = ref<number[]>([])
const found = ref<number[]>([])
const sdTime = ref(90)
const sdHintsLeft = ref(2)
const sdMistakes = ref(0)
const sdHintIdx = ref(-1)
const sdShakeCell = ref(-1)
const sdPhase = ref<'idle' | 'play' | 'result'>('idle')
const sdResult = ref<any>(null)
// v2.1 P1-01 参数化：找不同差异数（服务端推荐 3→4，会员达标升档；离线保持 3）
const sdDiffs = ref(3)
let sdTimer: number | null = null

const sdCapped = () => (store.daily.trainCount['spotdiff'] || 0) >= CONFIG.caps.spotdiff

function genScene() {
  const pool = shuffle([...THEMES[currentTheme()]])
  const base = pool.slice(0, 16)
  const nDiffs = Math.min(Math.max(sdDiffs.value, 3), 4)
  const idxs = shuffle(Array.from({ length: 16 }, (_, i) => i)).slice(0, nDiffs)
  const alt = base.map((e, i) => {
    if (!idxs.includes(i)) return e
    const cands = pool.filter((x) => x !== e)
    return cands[Math.floor(Math.random() * cands.length)]
  })
  left.value = base
  right.value = alt
  diffs.value = idxs
  found.value = []
  sdTime.value = 90
  sdHintsLeft.value = 2
  sdMistakes.value = 0
  sdHintIdx.value = -1
  sdResult.value = null
}

function startSpot() {
  if (freeQuotaHit()) {
    gate.value = 'daily'
    track(EV.paywallView, { reason: 'daily', surface: 'visual_spotdiff' })
    return
  }
  if (task === 'free' && sdCapped()) {
    track(EV.trainCapHit, { game: 'spotdiff' })
    toast('今天练够啦，明天再来！')
    return
  }
  track(EV.focusGameStart, { game: 'spotdiff', size: 0, mode: currentTheme(), task })
  genScene()
  sdPhase.value = 'play'
  speak('找出两幅图里不一样的地方，点出来吧！')
  if (sdTimer) window.clearInterval(sdTimer)
  sdTimer = window.setInterval(() => {
    sdTime.value -= 1
    if (sdTime.value <= 0) finishSpot(false)
  }, 1000)
}

function tapSdCell(i: number) {
  if (sdPhase.value !== 'play' || found.value.includes(i)) return
  if (diffs.value.includes(i)) {
    found.value.push(i)
    sfx('ok')
    if (found.value.length >= Math.min(Math.max(sdDiffs.value, 3), 4)) finishSpot(true)
  } else {
    sdMistakes.value += 1
    sfx('err')
    sdShakeCell.value = i
    window.setTimeout(() => { if (sdShakeCell.value === i) sdShakeCell.value = -1 }, 450)
  }
}

function useSdHint() {
  if (sdHintsLeft.value <= 0 || sdPhase.value !== 'play') return
  const remain = diffs.value.filter((i) => !found.value.includes(i))
  if (!remain.length) return
  sdHintsLeft.value -= 1
  sdHintIdx.value = remain[0]
  sfx('click')
  const target = remain[0]
  window.setTimeout(() => { if (sdHintIdx.value === target) sdHintIdx.value = -1 }, 1600)
}

async function finishSpot(done: boolean) {
  if (sdTimer) { window.clearInterval(sdTimer); sdTimer = null }
  const timeUsed = 90 - Math.max(0, sdTime.value)
  const hintsUsed = 2 - sdHintsLeft.value
  track(EV.focusGameComplete, {
    game: 'spotdiff', size: 0, mode: currentTheme(), task, done,
    timeSec: timeUsed, found: found.value.length, hints: hintsUsed, mistakes: sdMistakes.value
  })
  const res: any = await submitTrainingResult({
    clientRunId: uid(), game: 'spotdiff', size: 0, mode: currentTheme(),
    warmup: task === 'warmup', assessment: task === 'assessment', done, ts: nowIso(),
    metrics: { found: found.value.length, timeSec: timeUsed, hints: hintsUsed, mistakes: sdMistakes.value }
  })
  sdResult.value = { found: found.value.length, timeUsed, hints: hintsUsed, mistakes: sdMistakes.value, done }
  sdPhase.value = 'result'
  if (done) sfx('star')
  await handleAfterSubmit(res, done ? '全都找到啦，你真是火眼金睛！' : '时间到啦，下次一定更快！')
}

// ================= 视觉追踪 =================
const TR_DURATION = 20
// 高阶路径 = 会员高级变体（PRD §6.3）：更快 + 更小跟随判定半径
const trHard = ref(false)
// v2.1 P1-01 参数化：基础版速度倍率（服务端推荐 1→1.25，会员达标升档；离线保持 1）
const trSpeed = ref(1)
const trMode = () => (trHard.value ? 'lissajous-hard' : 'lissajous')
function toggleHard() {
  if (!member.value) {
    gate.value = 'member'
    track(EV.paywallView, { reason: 'member', surface: 'visual_tracking_hard' })
    return
  }
  trHard.value = !trHard.value
  sfx('click')
}
const trPhase = ref<'idle' | 'run' | 'result'>('idle')
const boardRef = ref<HTMLElement | null>(null)
const trTarget = ref({ x: 50, y: 50 })
const trPointerPct = ref<{ x: number; y: number } | null>(null)
const trFollowMs = ref(0)
const trLoss = ref(0)
const trDevSum = ref(0)
const trDevN = ref(0)
const trRemain = ref(TR_DURATION)
const trResult = ref<any>(null)
let trRAF: number | null = null
let trT0 = 0
let trLast = 0
let trInside = false

const trCapped = () => (store.daily.trainCount['tracking'] || 0) >= CONFIG.caps.tracking

function startTracking() {
  if (freeQuotaHit()) {
    gate.value = 'daily'
    track(EV.paywallView, { reason: 'daily', surface: 'visual_tracking' })
    return
  }
  if (task === 'free' && trCapped()) {
    track(EV.trainCapHit, { game: 'tracking' })
    toast('今天练够啦，明天再来！')
    return
  }
  track(EV.focusGameStart, { game: 'tracking', size: 0, mode: trMode(), task })
  trPhase.value = 'run'
  trFollowMs.value = 0
  trLoss.value = 0
  trDevSum.value = 0
  trDevN.value = 0
  trRemain.value = TR_DURATION
  trResult.value = null
  trT0 = performance.now()
  trLast = trT0
  trInside = false
  speak('用手指跟着小宠物，别让它跑掉哦！')
  trRAF = requestAnimationFrame(trLoop)
}

function trLoop(now: number) {
  const dt = now - trLast
  trLast = now
  const tRaw = (now - trT0) / 1000
  // v2.1 P1-01 参数化：会员近绩达标后基础版提速 1.25×（高速变体仍是手动开关）
  const t = tRaw * (trHard.value ? 1.45 : trSpeed.value)
  const x = 50 + 32 * Math.sin(t * 0.9 + 0.6) * Math.cos(t * 0.23)
  const y = 50 + 30 * Math.sin(t * 1.3)
  trTarget.value = { x, y }
  trRemain.value = Math.max(0, TR_DURATION - tRaw)
  if (trPointerPct.value) {
    const dist = Math.hypot(trPointerPct.value.x - x, trPointerPct.value.y - y)
    if (dist < (trHard.value ? 11 : 15)) {
      trFollowMs.value += dt
      trDevSum.value += dist
      trDevN.value += 1
      trInside = true
    } else if (trInside) {
      trLoss.value += 1
      trInside = false
    }
  } else if (trInside) {
    trLoss.value += 1
    trInside = false
  }
  if (tRaw >= TR_DURATION) { finishTracking(false); return }
  trRAF = requestAnimationFrame(trLoop)
}

function onBoardPointer(e: PointerEvent) {
  const r = boardRef.value?.getBoundingClientRect()
  if (!r) return
  trPointerPct.value = {
    x: ((e.clientX - r.left) / r.width) * 100,
    y: ((e.clientY - r.top) / r.height) * 100
  }
}
function onBoardLeave() { trPointerPct.value = null }

async function finishTracking(giveUp: boolean) {
  if (trRAF) { cancelAnimationFrame(trRAF); trRAF = null }
  const followRate = Math.round((trFollowMs.value / (TR_DURATION * 1000)) * 100)
  const avgDev = trDevN.value ? Math.round((trDevSum.value / trDevN.value) * 10) / 10 : 0
  track(EV.focusGameComplete, {
    game: 'tracking', size: 0, mode: trMode(), task, done: !giveUp,
    followRate, losses: trLoss.value, avgDev
  })
  trResult.value = { followRate, losses: trLoss.value, avgDev }
  trPhase.value = 'result'
  const res: any = await submitTrainingResult({
    clientRunId: uid(), game: 'tracking', size: 0, mode: trMode(),
    warmup: task === 'warmup', assessment: task === 'assessment', done: !giveUp, ts: nowIso(),
    metrics: { followRate, losses: trLoss.value, avgDev, timeSec: TR_DURATION }
  })
  if (!giveUp) sfx('star')
  await handleAfterSubmit(res, giveUp ? '' : `你追上了小宠物 ${followRate}% 的时间，真棒！`)
}

function backHub() { router.replace('/kid/focus') }
function retry() {
  if (tab.value === 'spotdiff') startSpot()
  else startTracking()
}

onMounted(() => {
  // v2.1 P1-01 拉取训练参数（找不同差异数/追踪速度倍率；离线或失败保持本地默认）
  if (backendOnline()) {
    apiCall('/training/params').then((r) => {
      const d = r.data?.spotdiff?.recommendedDiffs
      if (typeof d === 'number' && d >= 3 && d <= 4) sdDiffs.value = d
      const s = r.data?.tracking?.recommendedSpeed
      if (typeof s === 'number' && s >= 1 && s <= 1.25) trSpeed.value = s
    }).catch(() => { /* 降级：保持默认 */ })
  }
  if (task === 'assessment' || task === 'warmup') {
    if (tab.value === 'tracking') startTracking()
    else startSpot()
  }
})
onUnmounted(() => {
  if (sdTimer) window.clearInterval(sdTimer)
  if (trRAF) cancelAnimationFrame(trRAF)
})
</script>

<template>
  <div class="page">

    <div v-if="task === 'free'" class="tabs">
      <button class="tab" :class="{ on: tab === 'spotdiff' }" @click="tab = 'spotdiff'">🔍 找不同</button>
      <button class="tab" :class="{ on: tab === 'tracking' }" @click="tab = 'tracking'">🐝 视觉追踪</button>
    </div>

    <!-- ============ 找不同 ============ -->
    <template v-if="tab === 'spotdiff'">
      <div v-if="sdPhase === 'idle'" class="card" style="text-align: center;">
        <div class="plan-title">🔍 找不同 · {{ THEME_NAMES[currentTheme()] }}主题</div>
        <p class="hint-text" style="margin: 8px 0 14px;">
          两幅图里藏着 <b>{{ sdDiffs }} 处不同</b>，90 秒内把它们都点出来！可以用 2 次提示。
          <template v-if="task === 'free'">今日还可玩 {{ Math.max(0, CONFIG.caps.spotdiff - (store.daily.trainCount['spotdiff'] || 0)) }} 局。</template>
        </p>
        <button class="btn btn-primary btn-big" :disabled="task === 'free' && sdCapped()" @click="startSpot">
          {{ task === 'free' && sdCapped() ? '今天练够啦' : '开始游戏' }}
        </button>
      </div>

      <template v-else>
        <div class="sd-hud">
          <span class="gh-chip">⏱ {{ sdTime }}s</span>
          <span class="gh-chip">已找到 {{ found.length }}/{{ sdDiffs }}</span>
          <span class="gh-chip">❌ {{ sdMistakes }}</span>
          <button class="btn btn-ghost" style="min-height: 40px; padding: 6px 14px;" :disabled="sdHintsLeft <= 0 || sdPhase !== 'play'" @click="useSdHint">
            💡 提示 ×{{ sdHintsLeft }}
          </button>
        </div>

        <div class="sd-panels">
          <div>
            <div class="sd-panel-label">图 1</div>
            <div class="sd-grid">
              <button v-for="(e, i) in left" :key="'l' + i" class="sd-cell"
                :class="{ found: found.includes(i), hint: sdHintIdx === i, shake: sdShakeCell === i }"
                @click="tapSdCell(i)">{{ e }}</button>
            </div>
          </div>
          <div>
            <div class="sd-panel-label">图 2</div>
            <div class="sd-grid">
              <button v-for="(e, i) in right" :key="'r' + i" class="sd-cell"
                :class="{ found: found.includes(i), hint: sdHintIdx === i, shake: sdShakeCell === i }"
                @click="tapSdCell(i)">{{ e }}</button>
            </div>
          </div>
        </div>

        <div v-if="sdPhase === 'result' && sdResult" class="card result-panel">
          <div class="rp-msg">{{ sdResult.done ? '🎉 全部找到！' : '⏰ 时间到！' }}</div>
          <div class="rp-time">{{ sdResult.found }}/{{ sdDiffs }} 处</div>
          <div class="rp-sub">用时 {{ sdResult.timeUsed }} 秒 · 提示 {{ sdResult.hints }} 次 · 误点 {{ sdResult.mistakes }} 次</div>
          <div class="rp-btns">
            <button v-if="task !== 'assessment'" class="btn btn-ghost" @click="retry">再玩一次</button>
            <button class="btn btn-primary" @click="backHub">返回训练馆</button>
          </div>
        </div>
      </template>
    </template>

    <!-- ============ 视觉追踪 ============ -->
    <template v-else>
      <div v-if="trPhase === 'idle'" class="card" style="text-align: center;">
        <div class="plan-title">🐝 追小宠物</div>
        <p class="hint-text" style="margin: 8px 0 14px;">
          用手指（或鼠标）跟着小宠物飞，坚持 {{ TR_DURATION }} 秒别跟丢！
          <template v-if="task === 'free'">今日还可玩 {{ Math.max(0, CONFIG.caps.tracking - (store.daily.trainCount['tracking'] || 0)) }} 局。</template>
        </p>
        <div class="perk-row">
          <button class="perk-chip" :class="{ on: trHard, locked: !member }" @click="toggleHard">
            👑 高阶路径{{ trHard ? ' · 已开启' : '' }}
          </button>
          <span class="hint-text">飞得更快、要跟得更紧</span>
        </div>
        <button class="btn btn-primary btn-big" :disabled="task === 'free' && trCapped()" @click="startTracking">
          {{ task === 'free' && trCapped() ? '今天练够啦' : '开始追踪' }}
        </button>
      </div>

      <template v-else>
        <div class="tr-hud">
          <span class="gh-chip">⏱ {{ trRemain.toFixed(1) }}s</span>
          <span class="gh-chip">跟丢 {{ trLoss }} 次</span>
        </div>
        <div
          ref="boardRef"
          class="tr-board"
          @pointerdown="onBoardPointer"
          @pointermove="onBoardPointer"
          @pointerup="onBoardPointer"
          @pointerleave="onBoardLeave"
        >
          <div class="tr-pet" :style="{ left: trTarget.x + '%', top: trTarget.y + '%' }">🐤</div>
          <div v-if="trPointerPct" class="tr-cursor" :style="{ left: trPointerPct.x + '%', top: trPointerPct.y + '%' }"></div>
        </div>
        <div class="center-note">用手指按在小宠物身上，跟着它移动</div>

        <div v-if="trPhase === 'result' && trResult" class="card result-panel">
          <div class="rp-msg">🎉 追踪完成！</div>
          <div class="rp-time">{{ trResult.followRate }}%</div>
          <div class="rp-sub">跟随率 · 跟丢 {{ trResult.losses }} 次 · 平均偏差 {{ trResult.avgDev }}</div>
          <div class="rp-btns">
            <button v-if="task !== 'assessment'" class="btn btn-ghost" @click="retry">再玩一次</button>
            <button class="btn btn-primary" @click="backHub">返回训练馆</button>
          </div>
        </div>
      </template>
    </template>

    <UnlockGate :show="!!gate" :reason="gate || 'daily'" @close="gate = ''" />
  </div>
</template>
