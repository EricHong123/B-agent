<script setup lang="ts">
import { onMounted } from 'vue'
import { useRoute } from 'vue-router'
import AppHead from './components/AppHead.vue'
import Overlays from './components/Overlays.vue'
import { bootSync } from './sync'

const route = useRoute()

// 启动同步：探测 appBackend → 建档 → 拉取权威状态 → 补交离线队列/上报埋点（离线时静默跳过）
onMounted(() => { void bootSync() })
</script>

<template>
  <div class="app-root">
    <AppHead />
    <router-view v-slot="{ Component }">
      <transition name="page" mode="out-in">
        <!-- v1.13.1：/admin 内部导航保持顶层 key 稳定（子路由切换不重建 Layout，避免会话重复拉取与导航闪烁） -->
        <component :is="Component" :key="route.path.startsWith('/admin') ? '/admin' : route.path" />
      </transition>
    </router-view>
    <Overlays />
  </div>
</template>
