<script setup lang="ts">
// v2.2 P5-01 课前呼吸锚：开课/训练前 30 秒「跟乐乐呼吸」（蓝图 §P5；Khan SEL 同源线）。
// 可跳过（跳过率埋点为运营指标，DoD <30%）；节奏 4s 吸 / 4s 呼，圆形缩放与语音提示同步。
import { ref, onMounted, onUnmounted } from 'vue'

const emit = defineEmits<{ (e: 'done'): void; (e: 'skip'): void }>()
const TOTAL = 30
const remain = ref(TOTAL)
const phase = ref<'in' | 'out'>('in')
let timer: number | null = null

onMounted(() => {
  timer = window.setInterval(() => {
    remain.value -= 1
    phase.value = phase.value === 'in' ? 'out' : 'in'
    if (remain.value <= 0) {
      if (timer) window.clearInterval(timer)
      emit('done')
    }
  }, 1000)
})
onUnmounted(() => { if (timer) window.clearInterval(timer) })

function skip() {
  if (timer) window.clearInterval(timer)
  emit('skip')
}
</script>

<template>
  <div class="breath-mask">
    <div class="breath-box">
      <div class="breath-title">🌿 和乐乐一起呼吸</div>
      <div class="breath-ring" :class="phase"><span>🦊</span></div>
      <div class="breath-text">{{ phase === 'in' ? '深吸一口气——' : '慢慢呼出来——' }}</div>
      <div class="breath-count">还剩 {{ remain }} 秒</div>
      <button class="link-btn" @click="skip">先跳过，直接开始</button>
    </div>
  </div>
</template>

<style scoped>
.breath-mask { position: fixed; inset: 0; background: rgba(20, 26, 48, 0.55); z-index: 60; display: flex; align-items: center; justify-content: center; }
.breath-box { background: #fff; border-radius: 24px; padding: 24px 32px; text-align: center; width: 270px; }
.breath-title { font-size: 15px; font-weight: 900; margin-bottom: 14px; }
.breath-ring {
  width: 112px; height: 112px; margin: 0 auto 12px; border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #ffe9c9, #ffd98a);
  display: flex; align-items: center; justify-content: center;
  font-size: 46px;
  transition: transform 4s ease-in-out;
  transform: scale(0.88);
}
.breath-ring.in { transform: scale(1.22); }
.breath-text { font-size: 15px; font-weight: 900; color: #354; }
.breath-count { font-size: 12px; color: #889; margin: 6px 0 10px; }
</style>