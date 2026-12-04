<script setup lang="ts">
// 运营报表：注册/订单/营收按日趋势（7/30/90 天）
import { ref, onMounted } from 'vue'
import { opsCall } from '../../opsClient'

const days = ref(30)
const trend = ref<any[]>([])
const err = ref('')

async function load() {
  const r = await opsCall(`/trend?days=${days.value}`)
  if (r.ok) { trend.value = r.data?.trend || []; err.value = '' }
  else err.value = r.status === 403 ? '无权限查看报表' : '加载失败'
}
onMounted(load)
const sum = (k: string) => trend.value.reduce((s, t) => s + (t[k] || 0), 0)
</script>

<template>
  <div>
    <h2 class="ops-h">运营报表</h2>
    <div v-if="err" class="ops-banner">{{ err }}</div>
    <div class="ops-panel">
      <div class="ops-form" style="margin-bottom: 10px;">
        <button class="ops-btn" :class="{ ghost: days !== 7 }" @click="days = 7; load()">7 天</button>
        <button class="ops-btn" :class="{ ghost: days !== 30 }" @click="days = 30; load()">30 天</button>
        <button class="ops-btn" :class="{ ghost: days !== 90 }" @click="days = 90; load()">90 天</button>
      </div>
      <div class="ops-cards">
        <div class="ops-card"><div class="num">{{ sum('reg') }}</div><div class="lab">区间新增注册</div></div>
        <div class="ops-card"><div class="num">{{ sum('orders') }}</div><div class="lab">区间订单</div></div>
        <div class="ops-card"><div class="num">¥{{ sum('revenue') }}</div><div class="lab">区间营收</div></div>
      </div>
      <table class="ops-tb">
        <thead><tr><th>日期</th><th>新增注册</th><th>订单</th><th>营收</th></tr></thead>
        <tbody>
          <tr v-for="t in [...trend].reverse()" :key="t.date">
            <td>{{ t.date }}</td><td>{{ t.reg }}</td><td>{{ t.orders }}</td><td>¥{{ t.revenue }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="ops-note">口径：注册=用户档案创建日；订单/营收按订单时间聚合（仅支付成功计入营收）。</div>
  </div>
</template>