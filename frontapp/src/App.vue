<script setup lang="ts">
import { useRoute } from 'vue-router'
import Overlays from './components/Overlays.vue'

const route = useRoute()
</script>

<template>
  <div class="app-root">
    <router-view v-slot="{ Component }">
      <transition name="page" mode="out-in">
        <component :is="Component" :key="route.path" />
      </transition>
    </router-view>
    <Overlays />
  </div>
</template>
