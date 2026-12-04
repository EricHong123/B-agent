<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { store } from '../store'
import { guard } from '../guard'
import { SKUS } from '../data/shop'

const props = defineProps<{ title?: string; back?: boolean }>()
const router = useRouter()

const sessionMin = computed(() => Math.max(0, Math.ceil((guard.sessionLimitSec - guard.sessionSec) / 60)))
const dayMin = computed(() => Math.max(0, Math.ceil((guard.dayLimitSec - store.daily.usedSec) / 60)))
const avatarEmoji = computed(() => {
  const sku = SKUS.find((s) => s.id === store.equipped['frame'])
  return sku ? sku.emoji : '🦊'
})
</script>

<template>
  <div class="kid-topbar">
    <button v-if="props.back !== false" class="icon-btn" aria-label="返回" @click="router.back()">‹</button>
    <div class="kt-avatar">{{ avatarEmoji }}</div>
    <div class="kt-title">{{ props.title || '乐智乐学' }}</div>
    <div class="kt-right">
      <div class="pill coin">🪙 {{ store.coins }}</div>
      <div class="pill time" :class="{ warn: sessionMin <= 3 || dayMin <= 3 }" :title="`本段剩余 ${sessionMin} 分钟 · 今日剩余 ${dayMin} 分钟`">⏳{{ sessionMin }}′</div>
    </div>
  </div>
</template>
