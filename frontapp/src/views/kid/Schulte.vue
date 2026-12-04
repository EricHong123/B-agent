<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { store, uid, nowIso, toast } from '../../store'
import { submitTrainingResult, getDailyPlan } from '../../api'
import { CONFIG } from '../../data/config'
import { sfx, speak } from '../../voice'
import { bestSchulteTimeSec, isMember } from '../../logic'
import { track, EV } from '../../track'
import { backendOnline, apiCall } from '../../backendClient'

const route = useRoute()
const router = useRouter()
const task = (route.query.task as string) || 'free' // free | assessment | warmup
const step = (route.query.step as string) || ''

const CANDIES = ['🍎', '🍋', '🍇', '🍓', '🍊', '🥝', '🍑', '🍉', '🫐', '🍒', '🥕', '🌽', '🍄', '🌸', '⭐', '🎈', '🐟', '🐸', '🐤', '🦋', '🍬', '🧁', '🍩', '🎀', '🚗', '⚽', '🧸', '🌈']

const phase = ref<'ready' | 'countdown' | 'play' | 'result' | 'capped'>('ready')
const size = ref(3)
const mode = ref<'pattern' | 'number'>('pattern')
const cells = ref<Array<{ v: number; done: boolean; wrong: boolean }>>([])
const emojiPool = ref<string[]>([])
const next = ref(1)
const elapsed = ref(0)
const errors = ref(0)
const distractions = ref(0)
const paused = ref(false)
const countNum = ref(3)
const result = ref<any>(null)
const picked = ref(0)
// v1.2.0 自适应：服务端推荐的舒尔特格数（GET /training/params；离线保持本地默认）
const recSize = ref<number | null>(null)
let timer: number | null = null
let countTimer: number | null = null

const choices = computed(() => {
  const band = store.child?.ageBand || '5-6'
  const a = store.assessment
  const list: Array<{ size: number; mode: 'pattern' | 'number'; label: string }> = [
    { size: 3, mode: 'pattern', label: '3×3 图案' }
  ]
  if (band === '7-8' || (a && a.done)) list.push({ size: 4, mode: 'pattern', label: '4×4 图案' })
  if (a && a.done && a.startSize >= 5) list.push({ size: 5, mode: a.startMode as 'pattern' | 'number', label: `5×5 ${a.startMode === 'number' ? '数字' : '图案'}` })
  // 6×6 挑战 = 会员高级变体（PRD §6.3 权益）；免费用户最高 5×5
  if (isMember()) list.push({ size: 6, mode: 'number', label: '6×6 挑战 👑' })
  return list
})

const capReason = ref<'cap' | 'free'>('cap')

function checkCap(): boolean {
  if (task !== 'free') return true
  // 免费额度：每日 1 次专注训练（含热身；PRD §6.3）
  if (!isMember() && store.daily.trainsDone >= CONFIG.freeTier.trainsPerDay) {
    phase.value = 'capped'
    capReason.value = 'free'
    track(EV.trainCapHit, { game: 'schulte', reason: 'free_quota' })
    speak('免费体验每天可以练 1 次哦，开通会员不限量！')
    return false
  }
  if ((store.daily.trainCount['schulte'] || 0) >= CONFIG.caps.schulte) {
    phase.value = 'capped'
    capReason.value = 'cap'
    track(EV.trainCapHit, { game: 'schulte' })
    speak('今天练够啦，明天继续！')
    return false
  }
  return true
}

function startWith(s: number, m: 'pattern' | 'number') {
  if (!checkCap()) return
  size.value = s
  mode.value = m
  track(EV.focusGameStart, {
    game: 'schulte', size: s, mode: m, task,
    seq: (store.daily.trainCount['schulte'] || 0) + 1
  })
  const n = s * s
  const arr = Array.from({ length: n }, (_, i) => ({ v: i + 1, done: false, wrong: false }))
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp
  }
  cells.value = arr
  emojiPool.value = [...CANDIES].sort(() => Math.random() - 0.5)
  next.value = 1
  elapsed.value = 0
  errors.value = 0
  distractions.value = 0
  paused.value = false
  result.value = null
  phase.value = 'countdown'
  countNum.value = 3
  sfx('click')
  countTimer = window.setInterval(() => {
    countNum.value -= 1
    if (countNum.value > 0) { sfx('click'); return }
    if (countTimer) { window.clearInterval(countTimer); countTimer = null }
    phase.value = 'play'
    speak('开始！')
    timer = window.setInterval(() => { if (!paused.value) elapsed.value += 0.1 }, 100)
  }, 800)
}

function tapCell(i: number) {
  if (phase.value !== 'play' || paused.value) return
  const c = cells.value[i]
  if (!c || c.done) return
  if (c.v === next.value) {
    c.done = true
    sfx('ok')
    next.value += 1
    if (next.value > size.value * size.value) finish(true)
  } else {
    errors.value += 1
    sfx('err')
    c.wrong = true
    window.setTimeout(() => { c.wrong = false }, 400)
  }
}

function onVis() {
  if (document.hidden && phase.value === 'play' && !paused.value) {
    paused.value = true
    distractions.value += 1
  }
}
function resume() { paused.value = false; sfx('click') }

async function finish(done: boolean) {
  if (timer) { window.clearInterval(timer); timer = null }
  const timeSec = Math.round(elapsed.value * 10) / 10
  track(EV.focusGameComplete, {
    game: 'schulte', size: size.value, mode: mode.value, task, done,
    timeSec, errors: errors.value, distractions: distractions.value
  })
  const prevBest = bestSchulteTimeSec(size.value)
  const res: any = await submitTrainingResult({
    clientRunId: uid(), game: 'schulte', size: size.value, mode: mode.value,
    warmup: task === 'warmup', assessment: task === 'assessment', done,
    ts: nowIso(),
    metrics: { timeSec, errors: errors.value, distractions: distractions.value }
  })
  if (task === 'assessment') {
    if (step && !store.assessmentProgress.includes(step)) store.assessmentProgress.push(step)
    router.replace('/kid/assessment')
    return
  }
  if (res.queued) toast('网络不可用，成绩将在联网后自动同步')
  else {
    if (res.coins) toast(`+${res.coins} 乐智币 🪙`)
    if (res.newBadges && res.newBadges.length) toast(`🏅 新徽章：${res.newBadges.map((b: any) => b.name).join('、')}`)
  }
  if (done) {
    sfx('star')
    result.value = {
      timeSec, errors: errors.value, distractions: distractions.value, prevBest,
      first: prevBest == null,
      better: prevBest != null && timeSec < prevBest
    }
    phase.value = 'result'
    speak(prevBest == null ? '第一次记录，真棒！' : timeSec < (prevBest as number) ? '比上次更快啦！' : '完成训练，坚持就是进步！')
  } else {
    router.back()
  }
}

function playAgain() {
  if (task === 'free' && !checkCap()) return
  startWith(size.value, mode.value)
}
function backHub() { router.replace('/kid/focus') }
// 热身完成后的学习闭环入口（PRD C02：热身 → 上课拿专注加成）
function goLesson() {
  const id = getDailyPlan().lessonId
  router.replace(`/kid/lesson/${id}`)
}

const cellFont = computed(() => (size.value <= 4 ? '2rem' : size.value === 5 ? '1.6rem' : '1.15rem'))
const progressText = computed(() => `${Math.min(next.value - 1, size.value * size.value)}/${size.value * size.value}`)

onMounted(() => {
  document.addEventListener('visibilitychange', onVis)
  if (task === 'assessment') {
    startWith(Number(route.query.size || 3), ((route.query.mode as string) || 'pattern') as 'pattern' | 'number')
  } else if (task === 'warmup' || route.query.size) {
    const a = store.assessment
    startWith(
      Number(route.query.size || a?.startSize || (store.child?.ageBand === '7-8' ? 4 : 3)),
      ((route.query.mode as string) || a?.startMode || 'pattern') as 'pattern' | 'number'
    )
  } else {
    picked.value = 0
    if (backendOnline()) {
      apiCall('/training/params').then((r) => {
        const s = r.data?.schulte?.recommendedSize
        if (typeof s === 'number') {
          recSize.value = s
          const idx = choices.value.findIndex((c) => c.size === s)
          if (idx >= 0) picked.value = idx
        }
      }).catch(() => { /* 失败降级：保持默认选中 */ })
    }
    if (checkCap()) {
      phase.value = 'ready'
      speak('按从小到大的顺序，点一点')
    }
  }
})
onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVis)
  if (timer) window.clearInterval(timer)
  if (countTimer) window.clearInterval(countTimer)
})
</script>

<template>
  <div class="page">

    <!-- 玩法选择（自由模式） -->
    <div v-if="phase === 'ready'" class="card" style="text-align: center;">
      <div class="plan-title" style="margin-bottom: 8px;">怎么玩？</div>
      <p class="hint-text" style="margin-bottom: 16px;">
        按 <b>1 → {{ size * size }}</b> 的顺序依次点击格子。用时越短，专注越棒！点错了没关系，再点一次就好。
      </p>
      <div class="q-options" style="margin-bottom: 16px;">
        <button
          v-for="(c, i) in choices"
          :key="c.label"
          class="q-opt"
          :class="{ right: picked === i }"
          style="font-size: 15px; min-height: 56px;"
          @click="picked = i; sfx('click')"
        >{{ c.label }}<b v-if="recSize === c.size" style="margin-left: 6px; font-size: 11px; font-weight: 800; color: #fff; background: #ff9f43; border-radius: 8px; padding: 1px 6px; vertical-align: 2px;">推荐</b></button>
      </div>
      <button class="btn btn-primary btn-big" @click="startWith(choices[picked].size, choices[picked].mode)">开始挑战 🚀</button>
    </div>

    <!-- 每日上限 / 免费额度 -->
    <div v-else-if="phase === 'capped'" class="capped">
      <div class="big">{{ capReason === 'free' ? '👑' : '🌈' }}</div>
      <h2>{{ capReason === 'free' ? '今天的免费训练用完啦' : '今天练够啦！' }}</h2>
      <p class="hint-text">
        <template v-if="capReason === 'free'">免费体验每天可练 1 次专注训练。开通会员不限量，还有 6×6 挑战哦！</template>
        <template v-else>专注力训练贵在坚持，每天上限 {{ CONFIG.caps.schulte }} 盘效果最好。去别的地方玩玩吧～</template>
      </p>
      <button class="btn btn-primary" style="margin-top: 14px;" @click="backHub">返回训练馆</button>
    </div>

    <!-- 对局 -->
    <template v-else>
      <div class="game-head">
        <span class="gh-chip">⏱ {{ elapsed.toFixed(1) }}s</span>
        <span class="gh-chip">进度 {{ progressText }}</span>
        <span class="gh-chip">❌ {{ errors }}</span>
        <span class="gh-chip">{{ size }}×{{ size }} · {{ mode === 'number' ? '数字' : '图案' }}</span>
      </div>

      <div class="schulte-wrap card" style="padding: 12px;">
        <div class="schulte-grid" :style="{ gridTemplateColumns: `repeat(${size}, 1fr)` }">
          <button
            v-for="(c, i) in cells"
            :key="i"
            class="cell"
            :class="{ done: c.done, wrong: c.wrong }"
            :style="{ fontSize: cellFont }"
            @click="tapCell(i)"
          >
            <span v-if="mode === 'pattern'" class="cell-num">{{ c.v }}</span>
            <span v-if="mode === 'pattern'">{{ emojiPool[(c.v - 1) % emojiPool.length] }}</span>
            <span v-else>{{ c.v }}</span>
          </button>
        </div>

        <div v-if="phase === 'countdown'" class="countdown-overlay">
          <div class="cd-num">{{ countNum > 0 ? countNum : 'GO!' }}</div>
        </div>

        <div v-if="paused && phase === 'play'" class="pause-overlay">
          <div style="font-size: 48px;">⏸️</div>
          <h3>暂停了一下下（已记录 1 次分心）</h3>
          <button class="btn btn-primary btn-big" style="max-width: 260px;" @click="resume">我回来啦，继续！</button>
        </div>
      </div>

      <!-- 结算 -->
      <div v-if="phase === 'result' && result" class="card result-panel">
        <div class="rp-msg">{{ result.first ? '🎉 新纪录！' : result.better ? '🚀 刷新个人最佳！' : '💪 完成训练！' }}</div>
        <div class="rp-time">{{ result.timeSec }} 秒</div>
        <div class="rp-sub">
          点错 {{ result.errors }} 次 · 分心 {{ result.distractions }} 次
          <template v-if="result.prevBest != null"> · 个人最佳 {{ Math.round(result.prevBest) }} 秒</template>
        </div>
        <div class="rp-btns">
          <button v-if="task === 'warmup'" class="btn btn-teal" @click="goLesson">📚 去上今天的课</button>
          <button v-if="task !== 'assessment'" class="btn btn-ghost" @click="playAgain">再玩一次</button>
          <button class="btn btn-primary" @click="backHub">返回训练馆</button>
        </div>
      </div>
    </template>
  </div>
</template>
