<script setup lang="ts">
import { computed } from 'vue'
import { guard, endSession, dismissEyeCare, demoResetToday } from '../guard'
import { store } from '../store'

const lockInfo = computed(() => {
  switch (guard.lock) {
    case 'session':
      return {
        emoji: '🌙',
        title: '这一段学习完成啦',
        desc: `今天已经学习了 ${Math.max(1, Math.round(store.daily.usedSec / 60))} 分钟，真棒！休息一下眼睛吧。`,
        btn: '好的，去休息',
        action: endSession
      }
    case 'daily':
      return {
        emoji: '😴',
        title: '今天的时间用完啦',
        desc: '每天坚持学习很棒，但也要注意休息哦，我们明天见！',
      btn: store.controls.demoMode && import.meta.env.DEV ? '演示：重置今日时长' : '明天见',
      action: store.controls.demoMode && import.meta.env.DEV ? demoResetToday : null
      }
    case 'curfew':
      return {
        emoji: '🌃',
        title: '现在是休息时间',
        desc: `今天的学习时段是 ${store.controls.curfewStart} – ${store.controls.curfewEnd}，现在已经过啦。早点休息才能长得高！`,
        btn: '',
        action: null
      }
    default:
      return null
  }
})
</script>

<template>
  <!-- 时长管控遮罩（PRD §3.1：单次/日累计/宵禁，原生壳保障的 Web 模拟） -->
  <div v-if="lockInfo" class="overlay">
    <div class="overlay-card">
      <div class="ov-emoji">{{ lockInfo.emoji }}</div>
      <h2>{{ lockInfo.title }}</h2>
      <p>{{ lockInfo.desc }}</p>
      <button v-if="lockInfo.action" class="btn btn-primary btn-big" @click="lockInfo.action && lockInfo.action()">{{ lockInfo.btn }}</button>
      <div v-else class="ov-note">明天的计划已经准备好啦：新的课程和专注挑战在等你 🎈</div>
    </div>
  </div>

  <!-- 护眼提醒（G02，非强制，可关闭） -->
  <div v-else-if="guard.eyeCare" class="overlay soft">
    <div class="overlay-card">
      <div class="breath-circle">🫧</div>
      <h2>眼睛休息站</h2>
      <p>看着泡泡，吸气……呼气…… 还有 {{ guard.eyeCountdown }} 秒</p>
      <button class="btn btn-ghost" @click="dismissEyeCare()">我休息好啦</button>
    </div>
  </div>

  <!-- Toast -->
  <div class="toasts">
    <div v-for="t in store.toasts" :key="t.id" class="toast">{{ t.msg }}</div>
  </div>
</template>
