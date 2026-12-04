<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { store, toast } from '../../store'
import { getDailyPlan } from '../../api'
import { lessonNodes } from '../../logic'
import { UNITS, LESSONS } from '../../data/lessons'
import { speak } from '../../voice'
import KidTopBar from '../../components/KidTopBar.vue'
import KidNav from '../../components/KidNav.vue'

const router = useRouter()
const plan = computed(() => getDailyPlan())
const nodes = computed(() => lessonNodes())
const planLesson = computed(() => LESSONS.find((l) => l.id === plan.value.lessonId))
const gameName: Record<string, string> = { schulte: '舒尔特方格', spotdiff: '找不同', tracking: '视觉追踪' }

onMounted(() => {
  speak(`欢迎回来！${store.child ? store.child.nickname + '，' : ''}今天先热身专注力，再开始新课程吧`)
})

function openLesson(id: string) {
  const n = nodes.value.find((x) => x.id === id)
  if (n && n.locked) {
    toast('先完成前面的课才能解锁哦～')
    return
  }
  router.push(`/kid/lesson/${id}`)
}

function startToday() {
  if (!plan.value.warmupDone) router.push('/kid/focus?auto=warmup')
  else openLesson(plan.value.lessonId)
}
</script>

<template>
  <div class="page">
    <KidTopBar :back="false" title="乐智乐学" />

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
    </div>

    <div v-for="u in UNITS" :key="u.unit" class="unit">
      <div class="unit-head">
        <span class="unit-title">U{{ u.unit }} {{ u.title }}</span>
        <span v-if="u.status === 'locked'" class="unit-lock">🔒 {{ u.note }}</span>
      </div>
      <div v-if="u.status !== 'locked'" class="lesson-track">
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

    <KidNav active="map" />
  </div>
</template>
