<script setup lang="ts">
// 用户管理：手机号脱敏列表 + 检索 + 分页（合规：完整号码仅服务端检索匹配，永不回显）
import { ref, onMounted } from 'vue'
import { opsCall, opsDownloadCsv } from '../../opsClient'

const q = ref('')
const page = ref(1)
const data = ref<any>(null)
const err = ref('')
const member = ref('all')
const exporting = ref(false)
const expMsg = ref('')

/** 导出 CSV（合规：仅脱敏手机号；服务端留审计） */
async function doExport() {
  exporting.value = true
  expMsg.value = ''
  const r = await opsDownloadCsv(`/export/users?q=${encodeURIComponent(q.value.trim())}&member=${member.value}`)
  exporting.value = false
  expMsg.value = r.ok ? `✅ 已导出 ${r.name}` : `导出失败：${r.reason}`
}

async function load(p = page.value) {
  const r = await opsCall(`/users?q=${encodeURIComponent(q.value.trim())}&page=${p}&size=20`)
  if (r.ok) { data.value = r.data; page.value = p; err.value = '' }
  else err.value = r.status === 403 ? '无权限查看用户' : '加载失败'
}
onMounted(() => load(1))
const pages = () => (data.value ? Math.max(1, Math.ceil(data.value.total / data.value.size)) : 1)
</script>

<template>
  <div>
    <h2 class="ops-h">用户管理</h2>
    <div v-if="err" class="ops-banner">{{ err }}</div>
    <div v-if="expMsg" class="ops-note">{{ expMsg }}</div>
    <div class="ops-panel">
      <div class="ops-form" style="margin-bottom: 10px;">
        <div class="ops-field"><label>手机号检索（仅匹配，不回显完整号码）</label>
          <input v-model="q" class="ops-input" placeholder="输入完整手机号" @keyup.enter="load(1)">
        </div>
        <div class="ops-field"><label>会员</label>
          <select v-model="member" class="ops-input" @change="load(1)">
            <option value="all">全部</option><option value="member">仅会员</option><option value="free">仅免费</option>
          </select>
        </div>
        <button class="ops-btn" @click="load(1)">搜索</button>
        <button class="ops-btn ghost" :disabled="exporting" @click="doExport">{{ exporting ? '导出中…' : '导出 CSV' }}</button>
      </div>
      <table class="ops-tb" v-if="data">
        <thead><tr><th>手机号</th><th>注册时间</th><th>会员</th><th>会员到期</th><th>订单</th><th>累计消费</th><th>用码</th><th>完课</th></tr></thead>
        <tbody>
          <tr v-for="(u, i) in data.items" :key="i">
            <td>{{ u.phoneMasked }}</td>
            <td>{{ String(u.createdAt || '').slice(0, 10) }}</td>
            <td><span class="ops-tag" :class="u.member ? 'green' : 'gray'">{{ u.member ? '会员' : '免费' }}</span></td>
            <td>{{ u.member ? String(u.memberUntil || '').slice(0, 10) : '—' }}</td>
            <td>{{ u.orders }}</td>
            <td>¥{{ u.spent }}</td>
            <td>{{ u.codesUsed }}</td>
            <td>{{ u.lessons }}</td>
          </tr>
        </tbody>
      </table>
      <div v-if="data && !data.items.length" class="ops-note" style="padding: 14px 0;">没有匹配的用户（可清空检索条件后重试）。</div>
      <div class="ops-pager" v-if="data">
        共 {{ data.total }} 人 ·
        <button class="ops-btn ghost" :disabled="page <= 1" @click="load(page - 1)">上一页</button>
        {{ page }} / {{ pages() }}
        <button class="ops-btn ghost" :disabled="page >= pages()" @click="load(page + 1)">下一页</button>
      </div>
    </div>
  </div>
</template>