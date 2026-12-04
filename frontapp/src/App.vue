<script setup lang="ts">
import { useRoute } from 'vue-router'
import { store } from './store'
import Overlays from './components/Overlays.vue'

const route = useRoute()
</script>

<template>
  <div class="app-root">
    <div v-if="store.controls.demoMode" class="demo-banner">
      🧪 演示模式（原型专用）：时长限制按 1/10 缩短、宵禁关闭 · 可在「家长端 → 管控设置」关闭
    </div>
    <router-view v-slot="{ Component }">
      <transition name="page" mode="out-in">
        <component :is="Component" :key="route.path" />
      </transition>
    </router-view>
    <Overlays />
  </div>
</template>
