<script setup lang="ts">
// 订单管理：跨用户聚合列表 + 状态筛选 + 分页
import { ref, onMounted } from 'vue'
import { opsCall, opsDownloadCsv } from '../../opsClient'

const status = ref('')
const page = ref(1)
const data = ref<any>(null)
const err = ref('')
const exporting = ref(false)
const expMsg = ref('')

/** 导出 CSV（财务对账；仅脱敏手机号；服务端留审计） */
async function doExport() {
  exporting.value = true
  expMsg.value = ''
  const r = await opsDownloadCsv(`/export/orders?status=${encodeURIComponent(status.value)}`)
  exporting.value = false
  expMsg.value = r.ok ? `✅ 已导出 ${r.name}` : `导出失败：${r.reason}`
}

async function load(p = page.value) {
  const r = await opsCall(`/orders?status=${encodeURIComponent(status.value)}&page=${p}&size=20`)
  if (r.ok) { data.value = r.data; page.value = p; err.value = '' }
  else err.value = r.status === 403 ? '无权限查看订单' : '加载失败'
}
onMounted(() => load(1))
const pages = () => (data.value ? Math.max(1, Math.ceil(data.value.total / data.value.size)) : 1)
</script>

<template>
  <div>
    <h2 class="ops-h">订单管理</h2>
    <div v-if="err" class="ops-banner">{{ err }}</div>
    <div v-if="expMsg" class="ops-note">{{ expMsg }}</div>
    <div class="ops-panel">
      <div class="ops-form" style="margin-bottom: 10px;">
        <div class="ops-field"><label>状态</label>
          <select v-model="status" class="ops-input" @change="load(1)">
            <option value="">全部</option>
            <option value="支付">支付成功</option>
            <option value="兑换">兑换记录</option>
          </select>
        </div>
        <button class="ops-btn" @click="load(1)">刷新</button>
        <button class="ops-btn ghost" :disabled="exporting" @click="doExport">{{ exporting ? '导出中…' : '导出 CSV' }}</button>
      </div>
      <table class="ops-tb" v-if="data">
        <thead><tr><th>时间</th><th>用户</th><th>项目</th><th>金额</th><th>状态</th></tr></thead>
        <tbody>
          <tr v-for="o in data.items" :key="o.id">
            <td>{{ String(o.ts || '').replace('T', ' ').slice(0, 16) }}</td>
            <td>{{ o.phoneMasked }}</td>
            <td>{{ o.plan }}</td>
            <td>¥{{ o.amount }}</td>
            <td><span class="ops-tag" :class="String(o.status).includes('兑换') ? 'blue' : 'green'">{{ o.status }}</span></td>
          </tr>
        </tbody>
      </table>
      <div v-if="data && !data.items.length" class="ops-note" style="padding: 14px 0;">没有符合条件的订单。</div>
      <div class="ops-pager" v-if="data">
        共 {{ data.total }} 单 ·
        <button class="ops-btn ghost" :disabled="page <= 1" @click="load(page - 1)">上一页</button>
        {{ page }} / {{ pages() }}
        <button class="ops-btn ghost" :disabled="page >= pages()" @click="load(page + 1)">下一页</button>
      </div>
    </div>
  </div>
</template>