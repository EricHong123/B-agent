<script setup lang="ts">
import { useRoute } from 'vue-router'
import AppHead from './components/AppHead.vue'
import Overlays from './components/Overlays.vue'

const route = useRoute()
</script>

<template>
  <div class="app-root">
    <AppHead />
    <router-view v-slot="{ Component }">
      <transition name="page" mode="out-in">
        <component :is="Component" :key="route.path" />
      </transition>
    </router-view>
    <Overlays />
  </div>
</template>
