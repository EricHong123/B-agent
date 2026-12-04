<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { store } from '../../store'
import { getDailyPlan } from '../../api'
import { CONFIG } from '../../data/config'
import { bestSchulteTimeSec, schulteTrend, isMember } from '../../logic'
import { speak } from '../../voice'
import { track, EV } from '../../track'
import KidNav from '../../components/KidNav.vue'
import UnlockGate from '../../components/UnlockGate.vue'
import BreathAnchor from '../../components/BreathAnchor.vue'

const route = useRoute()
const router = useRouter()
const plan = computed(() => getDailyPlan())
const gameName: Record<string, string> = { schulte: '舒尔特方格', spotdiff: '找不同', tracking: '视觉追踪' }
const member = computed(() => isMember())

const gate = ref(false)
function openGate() {
  gate.value = true
  track(EV.paywallView, { reason: 'daily', surface: 'focus_hub' })
}
// 免费额度：每日 1 次专注训练（含热身；PRD §6.3）
function trainQuotaLeft(): boolean {
  return member.value || store.daily.trainsDone < CONFIG.freeTier.trainsPerDay
}

const used = (g: string) => store.daily.trainCount[g] || 0
const capOf = (g: string) => (CONFIG.caps as Record<string, number>)[g] || 3
const best = computed(() => bestSchulteTimeSec())
const trend = computed(() => schulteTrend(7))
const trendMax = computed(() => Math.max(30, ...trend.value.map((t) => t.best ?? 0)))
const totalTrains = computed(() => store.training.filter((t) => t.done && !t.assessment).length)
const schulteCapped = computed(() => used('schulte') >= capOf('schulte'))
const visualCapped = computed(() => used('spotdiff') >= capOf('spotdiff') && used('tracking') >= capOf('tracking'))

// v2.2 P5-01 课前/训前呼吸锚：热身同享 30 秒「跟乐乐呼吸」（可跳过；跳过率埋点为运营指标）
const breathWarmTarget = ref('')
function pushWarmup(g: string) {
  breathWarmTarget.value = ''
  router.push(g === 'schulte' ? '/kid/schulte?task=warmup' : `/kid/visual?task=warmup&tab=${g}`)
}
function goWarmup() {
  if (!trainQuotaLeft()) { openGate(); return }
  const g = plan.value.game
  track(EV.breathAnchorShow, { lessonId: `warmup_${g}` })
  breathWarmTarget.value = g
}
function goSchulte() {
  if (!trainQuotaLeft()) { openGate(); return }
  if (schulteCapped.value) { speak('今天练够啦，明天继续！'); return }
  router.push('/kid/schulte')
}
function goVisual() {
  if (!trainQuotaLeft()) { openGate(); return }
  if (visualCapped.value) { speak('今天练够啦，明天继续！'); return }
  router.push('/kid/visual')
}

onMounted(() => {
  track(EV.focusHubView, { warmupDone: store.daily.warmupDone, auto: route.query.auto === 'warmup' })
  if (route.query.auto === 'warmup' && !store.daily.warmupDone) {
    goWarmup()
    return
  }
  speak('欢迎来到专注力训练馆')
})
</script>

<template>
  <div class="page">

    <div class="card warmup-card">
      <div class="plan-title">🔥 今日热身 <span class="plan-tag">完成后再上课 · 乐智币 ×1.2</span></div>
      <div class="plan-row" style="margin: 10px 0 14px; font-weight: 800;">
        <span>推荐玩法：{{ gameName[plan.game] }}</span>
        <span v-if="plan.warmupDone" class="done-tag">✅ 已完成热身</span>
      </div>
      <button v-if="!plan.warmupDone" class="btn btn-teal btn-big" @click="goWarmup">开始热身（约 3 分钟）</button>
      <div v-else class="done-tag" style="text-align: center; font-size: 15px;">热身完成，去地图开始今天的学习吧！</div>
    </div>

    <div v-if="!member" class="member-banner card">
      <span>👑 会员可解锁：训练不限量 · 6×6 挑战 · 高阶追踪路径</span>
      <button class="link-btn" @click="openGate">了解详情</button>
    </div>

    <div class="section-title">🕹️ 自由训练</div>
    <div class="game-cards">
      <button class="game-card" :disabled="schulteCapped" @click="goSchulte">
        <span class="gc-emoji">🔢</span>
        <span class="gc-name">舒尔特方格</span>
        <span class="gc-meta">按顺序点数字/图案</span>
        <span class="gc-meta">今日 {{ used('schulte') }}/{{ capOf('schulte') }} 盘</span>
        <span v-if="best != null" class="gc-meta">最佳 {{ Math.round(best) }} 秒</span>
        <span v-if="schulteCapped" class="cap-note">今天练够啦</span>
      </button>
      <button class="game-card" :disabled="visualCapped" @click="goVisual">
        <span class="gc-emoji">👀</span>
        <span class="gc-name">视觉训练</span>
        <span class="gc-meta">找不同 · 视觉追踪</span>
        <span class="gc-meta">找不同 {{ used('spotdiff') }}/{{ capOf('spotdiff') }} · 追踪 {{ used('tracking') }}/{{ capOf('tracking') }}</span>
        <span v-if="visualCapped" class="cap-note">今天练够啦</span>
      </button>
    </div>

    <div class="section-title">📈 我的专注</div>
    <div class="card focus-stats">
      <div class="stat-row"><span>累计专注训练</span><span>{{ totalTrains }} 次</span></div>
      <div class="stat-row"><span>舒尔特最佳用时</span><span>{{ best != null ? Math.round(best) + ' 秒' : '暂无记录' }}</span></div>
      <div class="trend-bars">
        <div v-for="t in trend" :key="t.date" class="tb-col">
          <div
            class="tb-bar"
            :class="{ none: t.best == null }"
            :style="{ height: t.best == null ? '6px' : Math.max(12, Math.round(((t.best as number) / trendMax) * 100)) + '%' }"
            :title="t.best != null ? `${Math.round(t.best as number)} 秒` : '未训练'"
          ></div>
          <span class="tb-label">{{ t.date.slice(5) }}</span>
        </div>
      </div>
      <div class="center-note">只和过去的自己比，每天进步一点点 🌱</div>
    </div>

    <div class="card assess-card">
      <template v-if="!store.assessment">
        <div class="plan-title">🧭 专注力基线测评</div>
        <p class="hint-text" style="margin: 6px 0 12px;">
          4 个专注小游戏，约 5 分钟。没有对错，只是帮你找到最适合自己的练习起点。
        </p>
        <button class="btn btn-primary btn-big" @click="router.push('/kid/assessment')">开始测评</button>
      </template>
      <template v-else>
        <div class="plan-title">🧭 基线测评已完成</div>
        <p class="hint-text" style="margin: 6px 0 12px;">
          当前练习起点：{{ store.assessment.startSize }}×{{ store.assessment.startSize }}
          {{ store.assessment.startMode === 'number' ? '数字' : '图案' }}模式（{{ store.assessment.doneAt.slice(0, 10) }}）
        </p>
        <button class="btn btn-ghost btn-big" @click="router.push('/kid/assessment')">查看测评结果</button>
      </template>
    </div>

    <!-- v2.2 P5-01 训前呼吸锚（30 秒，可跳过） -->
    <BreathAnchor
      v-if="breathWarmTarget"
      @done="pushWarmup(breathWarmTarget)"
      @skip="track(EV.breathAnchorSkip, { lessonId: `warmup_${breathWarmTarget}` }); pushWarmup(breathWarmTarget)"
    />

    <UnlockGate :show="gate" reason="daily" @close="gate = false" />
    <KidNav active="focus" />
  </div>
</template>
