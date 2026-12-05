<script setup lang="ts">
// 营收分析：日/月聚合序列 + 总额/付费用户/ARPPU
import { ref, onMounted } from 'vue'
import { opsCall } from '../../opsClient'

const range = ref<'day' | 'month'>('day')
const data = ref<any>(null)
const err = ref('')

async function load() {
  const r = await opsCall(`/revenue?range=${range.value}`)
  if (r.ok) { data.value = r.data; err.value = '' }
  else err.value = r.status === 403 ? '无权限查看营收' : '加载失败'
}
onMounted(load)
</script>

<template>
  <div>
    <h2 class="ops-h">营收分析</h2>
    <div v-if="err" class="ops-banner">{{ err }}</div>
    <div v-if="data" class="ops-cards">
      <div class="ops-card"><div class="num">¥{{ data.total }}</div><div class="lab">{{ range === 'day' ? '近 30 天营收' : '近 12 月营收' }}</div></div>
      <div class="ops-card"><div class="num">{{ data.payers }}</div><div class="lab">付费用户数</div></div>
      <div class="ops-card"><div class="num">¥{{ data.arppu }}</div><div class="lab">ARPPU（人均付费）</div></div>
    </div>
    <div class="ops-panel">
      <div class="ops-form" style="margin-bottom: 10px;">
        <button class="ops-btn" :class="{ ghost: range !== 'day' }" @click="range = 'day'; load()">按日</button>
        <button class="ops-btn" :class="{ ghost: range !== 'month' }" @click="range = 'month'; load()">按月</button>
      </div>
      <table class="ops-tb" v-if="data">
        <thead><tr><th>{{ range === 'day' ? '日期' : '月份' }}</th><th>营收</th></tr></thead>
        <tbody>
          <tr v-for="s in [...data.series].reverse()" :key="s.date"><td>{{ s.date }}</td><td>¥{{ s.amount }}</td></tr>
          <tr v-if="!data.series.length"><td colspan="2" style="color: #99a;">暂无营收数据</td></tr>
        </tbody>
      </table>
    </div>
    <div class="ops-note">口径说明：仅统计支付成功/兑换产生金额的订单；沙箱环境订单为模拟支付（正式环境接支付验签后为真实流水）。</div>
  </div>
</template>