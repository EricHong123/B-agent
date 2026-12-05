<script setup lang="ts">
/**
 * App 级统一顶栏（App.vue 挂载，替代原各页 KidTopBar / 家长端 p-head）
 * - 标题与返回键由路由 meta 驱动（见 router.ts）；/kid/lesson/:id 动态取课题标题
 * - 返回键按 vue-router 历史深度（history.state.position）显隐：
 *   启动页/注册流/结算页不显示，直达 URL 冷启动不显示（position=0）
 * - 儿童端保留头像 / 乐智币 / 剩余时长胶囊；家长端仅返回 + 标题
 */
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { store } from '../store'
import { guard } from '../guard'
import { SKUS } from '../data/shop'
import { LESSONS } from '../data/lessons'

const route = useRoute()
const router = useRouter()

const isKid = computed(() => (route.meta.side as string) === 'kid')
const isBare = computed(() => !!route.meta.bare)

const headTitle = computed(() => {
  if (route.path.startsWith('/kid/lesson/')) {
    const l = LESSONS.find((x) => x.id === route.params.id)
    if (l) return l.title
  }
  return (route.meta.title as string) || '乐智乐学'
})

const canBack = computed(() => {
  if (route.meta.noBack || route.meta.bare) return false
  const st = window.history.state as { position?: number } | null
  if (st && typeof st.position === 'number') return st.position > 0
  return window.history.length > 1
})

const sessionMin = computed(() => Math.max(0, Math.ceil((guard.sessionLimitSec - guard.sessionSec) / 60)))
const dayMin = computed(() => Math.max(0, Math.ceil((guard.dayLimitSec - store.daily.usedSec) / 60)))
const avatarEmoji = computed(() => {
  const sku = SKUS.find((s) => s.id === store.equipped['frame'])
  return sku ? sku.emoji : '🦊'
})
</script>

<template>
  <div v-if="!isBare" class="app-head">
    <button v-if="canBack" class="ah-back" aria-label="返回" @click="router.back()">‹</button>
    <div v-if="isKid" class="kt-avatar">{{ avatarEmoji }}</div>
    <div v-else class="ah-badge" aria-hidden="true">🛡️</div>
    <div class="ah-title" :class="{ 'ah-title--parent': !isKid }">{{ headTitle }}</div>
    <div v-if="isKid" class="kt-metrics" :class="{ warn: sessionMin <= 3 || dayMin <= 3 }" :title="`本段剩余 ${sessionMin} 分钟 · 今日剩余 ${dayMin} 分钟`">
      <span class="kt-metric coin">🪙 {{ store.coins }}</span>
      <span class="kt-sep" aria-hidden="true"></span>
      <span class="kt-metric time">⏳{{ sessionMin }}′</span>
    </div>
  </div>
</template>