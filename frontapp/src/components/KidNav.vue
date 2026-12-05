<script setup lang="ts">
import { useRouter } from 'vue-router'

defineProps<{ active?: string }>()
const router = useRouter()
const items = [
  { id: 'map', label: '地图', emoji: '🗺️', path: '/kid/map' },
  { id: 'focus', label: '训练馆', emoji: '🎯', path: '/kid/focus' },
  { id: 'badges', label: '徽章', emoji: '🏅', path: '/kid/badges' },
  { id: 'settings', label: '设置', emoji: '⚙️', path: '/kid/settings' }
]
</script>

<template>
  <div class="kid-nav">
    <button
      v-for="it in items"
      :key="it.id"
      class="kn-item"
      :class="{ on: $props.active === it.id }"
      @click="router.push(it.path)"
    >
      <span class="kn-emoji">{{ it.emoji }}</span>
      <span>{{ it.label }}</span>
    </button>
  </div>
</template>
