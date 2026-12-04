<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { store, toast } from '../../store'
import { getDailyPlan } from '../../api'
import { lessonNodes, isMember } from '../../logic'
import { UNITS, LESSONS } from '../../data/lessons'
import { CONFIG } from '../../data/config'
import { speak } from '../../voice'
import { track, EV } from '../../track'
import KidNav from '../../components/KidNav.vue'
import UnlockGate from '../../components/UnlockGate.vue'
import Companion from '../../components/Companion.vue'

const router = useRouter()
const plan = computed(() => getDailyPlan())
const nodes = computed(() => lessonNodes())
const member = computed(() => isMember())
const planLesson = computed(() => LESSONS.find((l) => l.id === plan.value.lessonId))
const gameName: Record<string, string> = { schulte: '舒尔特方格', spotdiff: '找不同', tracking: '视觉追踪' }

const gate = ref<{ show: boolean; reason: 'member' | 'daily' }>({ show: false, reason: 'member' })
function openGate(reason: 'member' | 'daily') {
  gate.value = { show: true, reason }
  track(EV.paywallView, { reason, surface: 'map' })
}

// 单元门禁：U1 免费开放；U2/U3 会员专属（PRD §6.3）
function unitOpen(u: number): boolean {
  return u === 1 || member.value
}
// 免费额度：每日 1 课（PRD §6.3）
function lessonQuotaLeft(): boolean {
  return member.value || store.daily.lessonsDone < CONFIG.freeTier.lessonsPerDay
}

function openLesson(id: string) {
  const l = LESSONS.find((x) => x.id === id)
  if (l && !unitOpen(l.unit)) { openGate('member'); return }
  const n = nodes.value.find((x) => x.id === id)
  if (n && n.locked) {
    toast('先完成前面的课才能解锁哦～')
    return
  }
  if (!lessonQuotaLeft()) {
    track(EV.trainCapHit, { kind: 'lesson_quota' })
    openGate('daily')
    return
  }
  router.push(`/kid/lesson/${id}`)
}

function startToday() {
  if (!plan.value.warmupDone) {
    // 热身也占免费训练额度
    if (!member.value && store.daily.trainsDone >= CONFIG.freeTier.trainsPerDay) { openGate('daily'); return }
    router.push('/kid/focus?auto=warmup')
  } else openLesson(plan.value.lessonId)
}

onMounted(() => {
  speak(`欢迎回来！${store.child ? store.child.nickname + '，' : ''}今天先热身专注力，再开始新课程吧`)
})
</script>

<template>
  <div class="page">

    <div class="plan-card card">
      <div class="plan-title">📅 今日计划</div>
      <div class="plan-rows">
        <div class="plan-row">
          <span>{{ plan.warmupDone ? '✅' : '🎯' }} 专注热身 · {{ gameName[plan.game] }}</span>
          <span class="plan-tag">专注加成 ×1.2</span>
        </div>
        <div class="plan-row">
          <span>📚 今日课程 · {{ planLesson ? planLesson.title : '' }}</span>
          <span class="plan-tag">约 5 分钟</span>
        </div>
      </div>
      <button class="btn btn-primary btn-big" @click="startToday">
        {{ plan.warmupDone ? '🚀 开始学习' : '🎯 先去热身' }}
      </button>
      <div v-if="!member" class="free-note">
        免费体验：每天 1 课 + 1 次训练 · <button class="link-btn" @click="openGate('member')">👑 开通会员不限量</button>
      </div>
    </div>

    <!-- v2.1 P4-01 学习伙伴：成长只来自学习行为，无购买入口 -->
    <Companion />

    <div v-for="u in UNITS" :key="u.unit" class="unit">
      <div class="unit-head">
        <span class="unit-title">U{{ u.unit }} {{ u.title }}</span>
        <span v-if="!unitOpen(u.unit)" class="unit-lock">👑 {{ u.note }}</span>
        <span v-else-if="u.unit > 1" class="member-tag">👑 会员内容</span>
      </div>

      <!-- 会员未开通：单元级解锁入口（儿童端不出现价格，转化在家长端完成） -->
      <div v-if="!unitOpen(u.unit)" class="unit-locked card">
        <p class="hint-text" style="margin: 2px 0 10px;">
          {{ u.unit === 2 ? '认识图形、拼搭、方位、规律与对称——会员内容包 U2。' : '分类、推理、找规律、比较测量——会员内容包 U3。' }}
        </p>
        <button class="btn btn-primary" @click="openGate('member')">👑 请爸爸妈妈开通</button>
      </div>

      <div v-else class="lesson-track">
        <button
          v-for="n in nodes.filter((x) => x.unit === u.unit)"
          :key="n.id"
          class="lesson-node"
          :class="{ locked: n.locked, done: n.stars > 0 }"
          @click="openLesson(n.id)"
        >
          <span class="ln-num">{{ n.locked ? '🔒' : n.idx }}</span>
          <span class="ln-title">{{ n.title }}</span>
          <span class="ln-stars">{{ '★'.repeat(n.stars) }}{{ '☆'.repeat(Math.max(0, 3 - n.stars)) }}</span>
        </button>
      </div>
    </div>

    <UnlockGate :show="gate.show" :reason="gate.reason" @close="gate.show = false" />
    <KidNav active="map" />
  </div>
</template>
