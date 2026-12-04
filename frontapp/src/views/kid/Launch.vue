<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { store } from '../../store'
import { CONFIG } from '../../data/config'

const router = useRouter()

// C01 启动页：合规闸门（适龄提示/备案公示）→ 按状态分流
onMounted(() => {
  window.setTimeout(() => {
    if (!store.guardian || !store.guardian.consent) router.replace('/parent/signup')
    else if (!store.child) router.replace('/parent/profile')
    else router.replace('/kid/map')
  }, 1200)
})
</script>

<template>
  <div class="launch">
    <img class="launch-hero" src="/images/launch-hero.png" alt="乐智乐学 · 小狐狸与星星" />
    <h1>乐智乐学</h1>
    <p class="launch-sub">专注力训练 × 知识启蒙</p>
    <div class="launch-loading"><span></span><span></span><span></span></div>
    <div class="launch-footer">
      <div class="age-tip">{{ CONFIG.ageTip }}</div>
      <div>{{ CONFIG.filing.eduRecord }}</div>
      <div>{{ CONFIG.filing.icp }}</div>
    </div>
  </div>
</template>
