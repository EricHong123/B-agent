<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { store } from '../../store'
import { LESSONS } from '../../data/lessons'
import { nextLessonId } from '../../logic'
import { speak, sfx } from '../../voice'
import { track, EV } from '../../track'
import KidTopBar from '../../components/KidTopBar.vue'

const router = useRouter()
const s = computed(() => (store.lastSettle || {}) as any)
const lessonTitle = computed(() => LESSONS.find((l) => l.id === s.value.lessonId)?.title || '课程')
const nextId = computed(() => nextLessonId())

onMounted(() => {
  if (!store.lastSettle) {
    router.replace('/kid/map')
    return
  }
  track(EV.settleView, {
    lessonId: s.value.lessonId, stars: s.value.stars ?? 0, coins: s.value.coins ?? 0,
    warmupBonus: !!s.value.warmupBonus, queued: !!s.value.queued, rejected: !!s.value.rejected
  })
  sfx('star')
  window.setTimeout(() => sfx('coin'), 500)
  if (s.value.queued) speak('完成啦！联网后成绩会自动记录。')
  else if (s.value.rejected) speak('这次成绩没有记上，休息一下再试一次吧。')
  else speak(`太棒了！你拿到了 ${s.value.stars} 颗星和 ${s.value.coins} 个乐智币！`)
})

function goFocus() { router.replace('/kid/focus') }
function goMap() { router.replace('/kid/map') }
function goNext() { router.replace(`/kid/lesson/${nextId.value}`) }
</script>

<template>
  <div class="page">
    <KidTopBar :back="false" title="课程完成" />

    <div class="card settle-card">
      <template v-if="s.queued">
        <div style="font-size: 60px;">📡</div>
        <div class="settle-title">{{ lessonTitle }} 完成啦！</div>
        <div class="settle-sync">成绩已加入同步队列，联网后自动记录并发放奖励</div>
      </template>
      <template v-else-if="s.rejected">
        <div style="font-size: 60px;">🤗</div>
        <div class="settle-title">这次成绩没有记上</div>
        <div class="settle-sync">没关系，休息一下再试一次吧！</div>
      </template>
      <template v-else>
        <div class="settle-title">🎉 {{ lessonTitle }} 完成！</div>
        <div class="settle-stars">
          <span v-for="i in 3" :key="i" class="star" :class="{ on: i <= (s.stars || 0) }">{{ i <= (s.stars || 0) ? '⭐' : '☆' }}</span>
        </div>
        <div class="settle-coins">
          🪙 +{{ s.coins || 0 }}
          <span v-if="s.warmupBonus" class="bonus-tag">专注加成 ×1.2</span>
        </div>
        <div v-if="s.newBadges && s.newBadges.length" class="settle-badges">
          <div v-for="b in s.newBadges" :key="b.id" class="new-badge">{{ b.emoji }} 新徽章 · {{ b.name }}</div>
        </div>
      </template>

      <div class="settle-btns">
        <button v-if="!s.queued && !s.rejected && nextId !== s.lessonId" class="btn btn-teal btn-big" @click="goNext">
          📚 学下一课
        </button>
        <button class="btn btn-ghost btn-big" @click="goFocus">🎯 去练专注</button>
        <button class="btn btn-primary btn-big" @click="goMap">🗺️ 回到地图</button>
      </div>
      <div class="settle-tomorrow">🌈 明天的小目标：解锁下一课，收集更多星星！</div>
    </div>
  </div>
</template>
