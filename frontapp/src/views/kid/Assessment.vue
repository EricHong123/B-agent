<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { store, nowIso, toast } from '../../store'
import { applyBadges } from '../../logic'
import { track, EV } from '../../track'
import { backendOnline, apiCall } from '../../backendClient'
import { speak, sfx } from '../../voice'

const router = useRouter()
const band = computed(() => store.child?.ageBand || '5-6')

const steps = computed(() => [
  { id: 'schulte3', label: '第 1 关 · 图案方格 3×3', path: '/kid/schulte?task=assessment&step=schulte3&size=3&mode=pattern' },
  {
    id: 'schulte5',
    label: band.value === '7-8' ? '第 2 关 · 数字方格 5×5' : '第 2 关 · 图案方格 5×5',
    path: band.value === '7-8'
      ? '/kid/schulte?task=assessment&step=schulte5&size=5&mode=number'
      : '/kid/schulte?task=assessment&step=schulte5&size=5&mode=pattern'
  },
  { id: 'tracking', label: '第 3 关 · 追小宠物', path: '/kid/visual?task=assessment&step=tracking&tab=tracking' },
  { id: 'spotdiff', label: '第 4 关 · 找不同', path: '/kid/visual?task=assessment&step=spotdiff&tab=spotdiff' }
])

onMounted(() => {
  if (store.assessmentProgress.length >= 4 && !store.assessment) computeBaseline()
  else if (!store.assessment) speak('我们一起玩四个专注小游戏，找到属于你的专注起点吧！')
})

// 基线换算（PRD §6.1）：只定训练起点，不给儿童展示分数/等级标签
function computeBaseline() {
  // 取「最近一次」测评记录（倒序），重测后基线以新成绩为准
  const recs = store.training.filter((t) => t.assessment).slice().reverse()
  const s3 = recs.find((t) => t.size === 3)
  const s5 = recs.find((t) => t.size === 5)
  const tr = recs.find((t) => t.game === 'tracking')
  const sd = recs.find((t) => t.game === 'spotdiff')
  let startSize = 3
  let startMode = 'pattern'
  if (band.value === '7-8') {
    const t5 = s5?.metrics.timeSec ?? 999
    if (t5 <= 50) { startSize = 5; startMode = 'number' } else { startSize = 4; startMode = 'pattern' }
  } else {
    startSize = (s3?.metrics.timeSec ?? 99) <= 15 ? 4 : 3
    startMode = 'pattern'
  }
  store.assessment = {
    done: true,
    startSize,
    startMode,
    metrics: {
      s3: s3?.metrics.timeSec ?? -1,
      s5: s5?.metrics.timeSec ?? -1,
      tracking: tr?.metrics.followRate ?? -1,
      spotFound: sd?.metrics.found ?? -1
    },
    doneAt: nowIso()
  }
  store.assessmentProgress = []
  track(EV.assessmentComplete, { startSize, startMode, band: band.value })
  // 基线登记到后端（fb_assessment 徽章由服务端裁决发放）
  if (backendOnline()) void apiCall('/assessment', { method: 'POST', body: { assessment: store.assessment } })
  const nb = applyBadges('assessment', {})
  if (nb.length) toast(`🏅 新徽章：${nb.map((b: any) => b.name).join('、')}`)
  sfx('star')
  speak('测评完成！你的专注起点已经准备好，去学习吧！')
}

function goNextStep() {
  const i = steps.value.findIndex((s) => !store.assessmentProgress.includes(s.id))
  router.replace(i >= 0 ? steps.value[i].path : steps.value[0].path)
}
function retake() {
  // 测评有效性 30 天（PRD §5.3 C06）：避免频繁重测刷低基线获取不当推荐
  const doneAt = store.assessment?.doneAt
  if (doneAt) {
    const days = Math.floor((Date.now() - new Date(doneAt).getTime()) / 86400000)
    if (days < 30) {
      toast(`测评结果 30 天内有效，还可 ${30 - days} 天重新测评`)
      return
    }
  }
  store.assessment = null
  store.assessmentProgress = []
  router.replace(steps.value[0].path)
}
</script>

<template>
  <div class="page">

    <!-- 已完成：结果卡（无分数标签，只讲起点） -->
    <div v-if="store.assessment" class="card" style="text-align: center;">
      <div style="font-size: 64px;">🎉</div>
      <h2 style="margin: 8px 0;">测评完成，了不起！</h2>
      <p class="hint-text" style="margin-bottom: 16px;">
        你完成了全部 4 个专注挑战。我们为你找到了最合适的练习起点：<br />
        <b style="font-size: 17px; color: var(--primary-deep);">
          {{ store.assessment.startSize }}×{{ store.assessment.startSize }}
          {{ store.assessment.startMode === 'number' ? '数字' : '图案' }}模式
        </b>
      </p>
      <div class="note-card">测评没有对错，也不会给你打分或排名——它只是帮助找到适合自己的练习起点（PRD §6.1 儿童心理安全设计）。</div>
      <button class="btn btn-primary btn-big" @click="router.replace('/kid/map')">开始学习之旅 🚀</button>
      <button class="btn btn-ghost btn-big" style="margin-top: 10px;" @click="retake">重新测评（30 天后可再次测评）</button>
    </div>

    <!-- 未完成：步骤引导 -->
    <template v-else>
      <div class="card">
        <div class="plan-title">我们要玩 4 个专注小游戏</div>
        <p class="hint-text" style="margin: 8px 0 14px;">大约 5 分钟。放轻松，尽力玩就好，没有对错！</p>
        <div style="display: flex; flex-direction: column; gap: 10px;">
          <div v-for="(s, i) in steps" :key="s.id" class="plan-row" style="font-size: 15px;">
            <span>{{ store.assessmentProgress.includes(s.id) ? '✅' : i + 1 + '️⃣' }} {{ s.label }}</span>
            <span v-if="store.assessmentProgress.includes(s.id)" class="done-tag">完成</span>
          </div>
        </div>
      </div>
      <button class="btn btn-primary btn-big" @click="goNextStep">
        {{ store.assessmentProgress.length ? '继续测评 ▶' : '开始测评 ▶' }}
      </button>
    </template>
  </div>
</template>
