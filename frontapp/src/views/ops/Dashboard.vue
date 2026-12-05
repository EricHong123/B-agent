<script setup lang="ts">
// 运营概览：核心指标卡 + 近 7 天趋势
import { ref, onMounted } from 'vue'
import { opsCall } from '../../opsClient'

const ov = ref<any>(null)
const trend = ref<any[]>([])
const err = ref('')

onMounted(async () => {
  const [a, b] = await Promise.all([opsCall('/overview'), opsCall('/trend?days=7')])
  if (a.ok) ov.value = a.data
  else err.value = a.status === 403 ? '无权限查看概览' : '加载失败'
  if (b.ok) trend.value = b.data?.trend || []
})
</script>

<template>
  <div>
    <h2 class="ops-h">概览</h2>
    <div v-if="err" class="ops-banner">{{ err }}</div>
    <div v-if="ov" class="ops-cards">
      <div class="ops-card"><div class="num">{{ ov.users }}</div><div class="lab">注册用户</div></div>
      <div class="ops-card"><div class="num">{{ ov.newToday }}</div><div class="lab">今日新增</div></div>
      <div class="ops-card"><div class="num">{{ ov.activeToday }}</div><div class="lab">今日活跃</div></div>
      <div class="ops-card"><div class="num">{{ ov.members }}</div><div class="lab">有效会员</div></div>
      <div class="ops-card"><div class="num">¥{{ ov.revenue }}</div><div class="lab">累计营收</div></div>
      <div class="ops-card"><div class="num">{{ ov.orders }}</div><div class="lab">订单总数</div></div>
      <div class="ops-card"><div class="num">{{ ov.codesUnused }}</div><div class="lab">未用授权码</div></div>
      <div class="ops-card"><div class="num">{{ ov.guardToday }}</div><div class="lab">今日护栏拦截</div></div>
    </div>
    <div class="ops-panel">
      <h3>近 7 天</h3>
      <table class="ops-tb">
        <thead><tr><th>日期</th><th>新增注册</th><th>订单</th><th>营收</th></tr></thead>
        <tbody>
          <tr v-for="t in trend" :key="t.date"><td>{{ t.date }}</td><td>{{ t.reg }}</td><td>{{ t.orders }}</td><td>¥{{ t.revenue }}</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</template>