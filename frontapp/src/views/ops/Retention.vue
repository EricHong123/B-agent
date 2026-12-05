<script setup lang="ts">
// 留存漏斗（v1.15.0 E5-03）：D1/D7/D30 留存与注册批次明细
import { ref, onMounted } from 'vue'
import { opsCall } from '../../opsClient'

const data = ref<any>(null)
const err = ref('')
const loading = ref(true)

async function load() {
  loading.value = true
  const r = await opsCall('/retention')
  loading.value = false
  if (r.ok) { data.value = r.data; err.value = '' }
  else err.value = r.status === 403 ? '无权限查看留存报表' : `加载失败${r.status ? `（${r.status}）` : '（网络异常）'}`
}
onMounted(load)

const pct = (n: number) => (n > 0 ? `${n}%` : '—')
/** 留存条宽度：以 D1 为基准的相对可视化 */
const barW = (rate: number, base: number) => (base > 0 ? Math.max(2, Math.min(100, (rate / base) * 100)) : 0)
</script>

<template>
  <div>
    <h2 class="ops-h">留存分析</h2>
    <div v-if="err" class="ops-banner">{{ err }}</div>
    <div v-if="loading" class="ops-note" style="padding: 12px 0;">正在计算留存…</div>

    <template v-if="data">
      <div class="ops-cards">
        <div class="ops-card"><div class="num">{{ data.totals.registered }}</div><div class="lab">统计批次内注册</div></div>
        <div class="ops-card"><div class="num">{{ data.activesToday }}</div><div class="lab">今日活跃</div></div>
        <div class="ops-card"><div class="num">{{ pct(data.totals.d1Rate) }}</div><div class="lab">次日留存 D1</div></div>
        <div class="ops-card"><div class="num">{{ pct(data.totals.d7Rate) }}</div><div class="lab">7 日留存 D7</div></div>
        <div class="ops-card"><div class="num">{{ pct(data.totals.d30Rate) }}</div><div class="lab">30 日留存 D30</div></div>
      </div>

      <div class="ops-panel">
        <h3>留存漏斗（注册后是否仍活跃）</h3>
        <div v-for="row in [
          { k: '注册', n: data.totals.registered, r: 100 },
          { k: '次日 D1', n: data.totals.d1, r: data.totals.d1Rate },
          { k: '7 日 D7', n: data.totals.d7, r: data.totals.d7Rate },
          { k: '30 日 D30', n: data.totals.d30, r: data.totals.d30Rate }
        ]" :key="row.k" style="display: flex; align-items: center; gap: 10px; margin-bottom: 8px;">
          <div style="width: 74px; font-size: 12.5px; color: #556; font-weight: 700;">{{ row.k }}</div>
          <div style="flex: 1; background: #eef1f8; border-radius: 999px; height: 20px; overflow: hidden;">
            <div :style="{ width: barW(row.r, 100) + '%', height: '100%', background: row.k === '注册' ? '#9aa4bd' : '#2f6bff' }"></div>
          </div>
          <div style="width: 96px; text-align: right; font-size: 12.5px; color: #334;">
            {{ row.n }} 人<template v-if="row.k !== '注册'"> · {{ pct(row.r) }}</template>
          </div>
        </div>
        <div class="ops-note">
          口径：活跃 = 当日有完课/训练记录或学习历史条目；D<i>N</i> = 注册后第 N 天仍活跃。
          仅统计「已经过去那一天」的注册用户，避免分母被新注册稀释。
          **沙箱环境用户多为当日注册，D1+ 天然偏低，不代表真实产品表现。**
        </div>
      </div>

      <div class="ops-panel">
        <h3>按注册日批次（最近 30 天）</h3>
        <table class="ops-tb" v-if="data.cohorts.length">
          <thead><tr><th>注册日</th><th>注册数</th><th>D1</th><th>D7</th><th>D30</th></tr></thead>
          <tbody>
            <tr v-for="c in data.cohorts" :key="c.date">
              <td>{{ c.date }}</td><td>{{ c.reg }}</td>
              <td>{{ c.d1 }}<span style="color: #99a;"> · {{ c.reg ? Math.round(c.d1 / c.reg * 100) : 0 }}%</span></td>
              <td>{{ c.d7 }}</td><td>{{ c.d30 }}</td>
            </tr>
          </tbody>
        </table>
        <div v-else class="ops-note">暂无批次数据。</div>
      </div>
    </template>
  </div>
</template>