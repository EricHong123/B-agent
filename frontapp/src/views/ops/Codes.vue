<script setup lang="ts">
// 授权码管理：批量生成（同 gen-codes.mjs 码源 codes.json）+ 状态列表 + 撤销
import { ref, onMounted } from 'vue'
import { opsCall } from '../../opsClient'

const count = ref(10)
const days = ref(30)
const channel = ref('')
const note = ref('')
const status = ref('')
const page = ref(1)
const data = ref<any>(null)
const err = ref('')
const genMsg = ref('')
const lastCodes = ref<string[]>([])
const busy = ref(false)
const stats = ref<any>(null)

/** 渠道效果：按 channel 聚合发放/核销/撤销与核销率（判断投放质量） */
async function loadStats() {
  const r = await opsCall('/codes/stats')
  if (r.ok) stats.value = r.data
}

async function load(p = page.value) {
  const r = await opsCall(`/codes?status=${encodeURIComponent(status.value)}&page=${p}&size=20`)
  if (r.ok) { data.value = r.data; page.value = p; err.value = '' }
  else err.value = r.status === 403 ? '无权限管理授权码' : '加载失败'
}
onMounted(() => { void load(1); void loadStats() })

async function generate() {
  busy.value = true
  genMsg.value = ''
  // 前端先拦一道：数量必须是 1–500 整数（服务端同样强校验，双保险）
  if (!Number.isInteger(count.value) || count.value < 1 || count.value > 500) {
    busy.value = false
    genMsg.value = '❌ 数量需为 1–500 的整数'
    return
  }
  const r = await opsCall('/codes/generate', { method: 'POST', body: { count: count.value, days: days.value, channel: channel.value || 'ops', note: note.value } })
  busy.value = false
  if (r.ok) {
    lastCodes.value = r.data.codes || []
    genMsg.value = `✅ 已生成 ${lastCodes.value.length} 个（${r.data.days} 天有效）`
    load(1); void loadStats()
  } else if (r.data?.reason === 'invalid_count') genMsg.value = `❌ ${r.data.message || '数量非法'}`
  else if (r.data?.reason === 'invalid_days') genMsg.value = `❌ ${r.data.message || '天数非法'}`
  else genMsg.value = `生成失败${r.status ? `（${r.status}）` : '（网络异常）'}`
}

async function revoke(code: string) {
  if (!window.confirm(`撤销授权码 ${code}？撤销后不可再兑换。`)) return
  const r = await opsCall('/codes/revoke', { method: 'POST', body: { code } })
  if (r.ok) { load(page.value); void loadStats() }
  else genMsg.value = '撤销失败'
}

function copyAll() {
  void navigator.clipboard?.writeText(lastCodes.value.join('\n'))
  genMsg.value = '已复制新码面到剪贴板'
}
const pages = () => (data.value ? Math.max(1, Math.ceil(data.value.total / data.value.size)) : 1)
</script>

<template>
  <div>
    <h2 class="ops-h">授权码管理</h2>
    <div v-if="err" class="ops-banner">{{ err }}</div>
    <div v-if="stats" class="ops-panel">
      <h3>渠道效果分析</h3>
      <div class="ops-cards">
        <div class="ops-card"><div class="num">{{ stats.totals.issued }}</div><div class="lab">累计发放</div></div>
        <div class="ops-card"><div class="num">{{ stats.totals.used }}</div><div class="lab">已核销</div></div>
        <div class="ops-card"><div class="num">{{ stats.totals.unused }}</div><div class="lab">未使用</div></div>
        <div class="ops-card"><div class="num">{{ stats.totals.revoked }}</div><div class="lab">已撤销</div></div>
        <div class="ops-card"><div class="num">{{ stats.totals.redeemRate }}%</div><div class="lab">整体核销率</div></div>
      </div>
      <table class="ops-tb" v-if="stats.channels.length">
        <thead><tr><th>渠道</th><th>发放</th><th>已核销</th><th>已撤销</th><th>核销率</th><th>累计天数</th></tr></thead>
        <tbody>
          <tr v-for="c in stats.channels" :key="c.channel">
            <td>{{ c.channel }}</td><td>{{ c.issued }}</td><td>{{ c.used }}</td><td>{{ c.revoked }}</td>
            <td><span class="ops-tag" :class="c.redeemRate >= 20 ? 'green' : (c.redeemRate > 0 ? 'blue' : 'gray')">{{ c.redeemRate }}%</span></td>
            <td>{{ c.days }}</td>
          </tr>
        </tbody>
      </table>
      <div class="ops-note">口径：核销率 = 已核销 ÷（发放 − 已撤销）；撤销码不计入分母。渠道来自生成时填写的「渠道」字段。</div>
    </div>
    <div class="ops-panel">
      <h3>批量生成</h3>
      <div class="ops-form">
        <div class="ops-field"><label>数量（≤500）</label><input v-model.number="count" class="ops-input" type="number" min="1" max="500" step="1" style="width: 90px;"></div>
        <div class="ops-field"><label>有效天数</label><input v-model.number="days" class="ops-input" type="number" min="1" style="width: 90px;"></div>
        <div class="ops-field"><label>渠道</label><input v-model="channel" class="ops-input" placeholder="如：直播间A"></div>
        <div class="ops-field"><label>备注</label><input v-model="note" class="ops-input" placeholder="选填"></div>
        <button class="ops-btn" :disabled="busy" @click="generate">{{ busy ? '生成中…' : '生成授权码' }}</button>
        <button v-if="lastCodes.length" class="ops-btn ghost" @click="copyAll">复制码面</button>
      </div>
      <div v-if="genMsg" class="ops-note">{{ genMsg }}</div>
      <div v-if="lastCodes.length" class="ops-note" style="font-family: monospace;">{{ lastCodes.join('  ') }}</div>
    </div>
    <div class="ops-panel">
      <h3>码列表</h3>
      <div class="ops-form" style="margin-bottom: 10px;">
        <select v-model="status" class="ops-input" @change="load(1)">
          <option value="">全部状态</option>
          <option value="fresh">未使用</option>
          <option value="used">已核销</option>
          <option value="revoked">已撤销</option>
        </select>
      </div>
      <table class="ops-tb" v-if="data">
        <thead><tr><th>码面</th><th>天数</th><th>渠道</th><th>状态</th><th>核销</th><th>签发时间</th><th></th></tr></thead>
        <tbody>
          <tr v-for="c in data.items" :key="c.code">
            <td style="font-family: monospace;">{{ c.code }}</td>
            <td>{{ c.days }} 天</td>
            <td>{{ c.channel || '—' }}</td>
            <td><span class="ops-tag" :class="c.status === 'fresh' ? 'green' : c.status === 'used' ? 'blue' : 'red'">{{ { fresh: '未使用', used: '已核销', revoked: '已撤销' }[c.status] }}</span></td>
            <td>{{ c.usedCount }}{{ c.usedBy.length ? '（' + c.usedBy.join('、') + '）' : '' }}</td>
            <td>{{ c.issuedAt ? String(c.issuedAt).slice(0, 10) : '—' }}</td>
            <td><button v-if="c.status === 'fresh'" class="ops-btn danger" style="padding: 3px 10px;" @click="revoke(c.code)">撤销</button></td>
          </tr>
        </tbody>
      </table>
      <div class="ops-pager" v-if="data">
        共 {{ data.total }} 个 ·
        <button class="ops-btn ghost" :disabled="page <= 1" @click="load(page - 1)">上一页</button>
        {{ page }} / {{ pages() }}
        <button class="ops-btn ghost" :disabled="page >= pages()" @click="load(page + 1)">下一页</button>
      </div>
      <div class="ops-note">码源与 scripts/gen-codes.mjs 共用 data/codes.json；兑换在用户端「会员页 → 兑换码」完成，核销状态按用户档案反查（生产应换独立台账）。</div>
    </div>
  </div>
</template>