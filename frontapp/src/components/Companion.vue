<script setup lang="ts">
// 学习伙伴卡片（v2.1 P4-01）：儿童端地图展示乐乐的形态/成长值/进化进度。
// 纯推导自 store（服务端权威镜像），无任何可交互加分入口（红线：不可购买）。
import { computed } from 'vue'
import { store } from '../store'
import { computeCompanion, activeDaysOf } from '../companion'

const comp = computed(() => computeCompanion((store.lessonRecords || {}) as any, activeDaysOf(store as any)))
</script>

<template>
  <div class="card companion-card">
    <div class="comp-face">
      <span class="comp-emoji">{{ comp.emoji }}</span>
      <span v-if="comp.accessory" class="comp-accessory">{{ comp.accessory }}</span>
    </div>
    <div class="comp-info">
      <div class="comp-name">乐乐 · {{ comp.stageName }}</div>
      <div class="bar-track" style="height: 10px;">
        <div class="bar-fill" :style="{ width: comp.pct + '%', background: '#ffb35c' }"></div>
      </div>
      <div class="comp-hint">
        成长值 {{ comp.xp }}
        <template v-if="comp.next"> · 再学一轮就能进化成「{{ comp.next.name }}{{ comp.next.accessory }}」</template>
        <template v-else> · 已经是最高形态啦 👑</template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.companion-card { display: flex; align-items: center; gap: 14px; padding: 12px 16px; margin-bottom: 12px; }
.comp-face { position: relative; font-size: 40px; line-height: 1; flex-shrink: 0; }
.comp-accessory { position: absolute; top: -8px; right: -10px; font-size: 18px; }
.comp-info { flex: 1; min-width: 0; }
.comp-name { font-size: 14px; font-weight: 900; margin-bottom: 6px; }
.comp-hint { font-size: 11px; color: #889; margin-top: 5px; }
</style>