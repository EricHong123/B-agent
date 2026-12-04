<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { store, ownsSku } from '../../store'
import { BADGES } from '../../data/badges'
import { SKUS } from '../../data/shop'
import KidTopBar from '../../components/KidTopBar.vue'
import KidNav from '../../components/KidNav.vue'

const router = useRouter()
const knowledge = computed(() => BADGES.filter((b) => b.series === 'knowledge'))
const focus = computed(() => BADGES.filter((b) => b.series === 'focus'))
const unlockedCount = computed(() => Object.keys(store.badges).length)
const ownedSkus = computed(() => SKUS.filter((s) => ownsSku(s.id)))
function badgeOn(id: string) { return !!store.badges[id] }
function badgeDate(id: string) { return store.badges[id] ? store.badges[id].slice(0, 10) : '' }
</script>

<template>
  <div class="page">
    <KidTopBar title="🏅 徽章与图鉴" />

    <div class="card">
      <div class="plan-title">已收集 {{ unlockedCount }}/{{ BADGES.length }} 枚徽章</div>
      <div class="bar-track" style="margin-top: 10px;">
        <div class="bar-fill" :style="{ width: Math.round((unlockedCount / BADGES.length) * 100) + '%' }"></div>
      </div>
    </div>

    <div class="section-title">📚 知识徽章</div>
    <div class="badge-grid">
      <div v-for="b in knowledge" :key="b.id" class="badge-item" :class="{ off: !badgeOn(b.id) }">
        <div class="badge-emoji">{{ b.emoji }}</div>
        <div class="badge-name">{{ b.name }}</div>
        <div class="badge-desc">{{ b.desc }}</div>
        <div v-if="badgeOn(b.id)" class="badge-date">{{ badgeDate(b.id) }} 解锁</div>
      </div>
    </div>

    <div class="section-title">🎯 专注徽章</div>
    <div class="badge-grid">
      <div v-for="b in focus" :key="b.id" class="badge-item" :class="{ off: !badgeOn(b.id) }">
        <div class="badge-emoji">{{ b.emoji }}</div>
        <div class="badge-name">{{ b.name }}</div>
        <div class="badge-desc">{{ b.desc }}</div>
        <div v-if="badgeOn(b.id)" class="badge-date">{{ badgeDate(b.id) }} 解锁</div>
      </div>
    </div>

    <div class="section-title">👒 图鉴 · 我的装扮</div>
    <div class="card">
      <div v-if="ownedSkus.length <= 1" class="hint-text">还没有装扮哦，去学习赚乐智币，来商店换一身新衣服吧！</div>
      <div v-else style="display: flex; gap: 12px; flex-wrap: wrap;">
        <div v-for="s in ownedSkus" :key="s.id" style="text-align: center; width: 76px;">
          <div style="font-size: 34px;">{{ s.emoji }}</div>
          <div style="font-size: 11px; font-weight: 700;">{{ s.name }}</div>
        </div>
      </div>
      <button class="btn btn-primary" style="margin-top: 14px; width: 100%;" @click="router.push('/kid/shop')">🛍️ 去商店看看</button>
    </div>

    <KidNav active="badges" />
  </div>
</template>
