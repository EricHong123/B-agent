<script setup lang="ts">
// 管理员管理（仅 owner 可见可操作）：列表 + 创建 + 启用/禁用
import { ref, onMounted } from 'vue'
import { opsCall } from '../../opsClient'

const props = defineProps<{ me?: any }>()
const list = ref<any[]>([])
const err = ref('')
const username = ref('')
const name = ref('')
const role = ref('ops')
const password = ref('')
const msg = ref('')
const busy = ref(false)

async function load() {
  const r = await opsCall('/admins')
  if (r.ok) { list.value = r.data?.items || []; err.value = '' }
  else err.value = '加载失败'
}
onMounted(load)

async function create() {
  busy.value = true
  msg.value = ''
  const r = await opsCall('/admins', { method: 'POST', body: { username: username.value, name: name.value, role: role.value, password: password.value } })
  busy.value = false
  if (r.ok) { msg.value = `✅ 已创建管理员 ${username.value}（${role.value}）`; username.value = ''; name.value = ''; password.value = ''; load() }
  else {
    msg.value = r.data?.reason === 'forbidden' ? '仅超级管理员可创建' :
      r.data?.reason === 'weak_password' ? '密码至少 8 位' :
      r.data?.reason === 'bad_username' ? '用户名需 3–20 位字母/数字/下划线' :
      r.data?.reason === 'exists' ? '用户名已存在' : '创建失败'
  }
}

async function toggle(a: any) {
  const next = a.status === 'active' ? 'disabled' : 'active'
  if (next === 'disabled' && !window.confirm(`禁用管理员 ${a.username}？其会话将立即失效。`)) return
  const r = await opsCall('/admins/status', { method: 'POST', body: { id: a.id, status: next } })
  if (r.ok) load()
  else msg.value = r.data?.reason === 'self_disable_forbidden' ? '不能禁用自己的账号' : '操作失败'
}

const isOwner = () => props.me?.role === 'owner'
</script>

<template>
  <div>
    <h2 class="ops-h">管理员管理</h2>
    <div v-if="err" class="ops-banner">{{ err }}</div>
    <div v-if="!isOwner()" class="ops-banner">仅超级管理员（owner）可管理管理员账号。</div>
    <div class="ops-panel" v-if="isOwner()">
      <h3>创建管理员</h3>
      <div class="ops-form">
        <div class="ops-field"><label>用户名</label><input v-model="username" class="ops-input" placeholder="3–20 位字母/数字/下划线"></div>
        <div class="ops-field"><label>姓名</label><input v-model="name" class="ops-input" placeholder="显示名"></div>
        <div class="ops-field"><label>角色</label>
          <select v-model="role" class="ops-input">
            <option value="ops">运营（用户/授权码/报表）</option>
            <option value="finance">财务（订单/营收/报表）</option>
            <option value="support">客服（用户/订单/概览）</option>
            <option value="owner">超级管理员</option>
          </select>
        </div>
        <div class="ops-field"><label>初始密码（≥8 位）</label><input v-model="password" class="ops-input" type="password"></div>
        <button class="ops-btn" :disabled="busy" @click="create">创建</button>
      </div>
      <div v-if="msg" class="ops-note">{{ msg }}</div>
    </div>
    <div class="ops-panel">
      <h3>管理员列表</h3>
      <table class="ops-tb">
        <thead><tr><th>用户名</th><th>姓名</th><th>角色</th><th>状态</th><th>最近登录</th><th v-if="isOwner()"></th></tr></thead>
        <tbody>
          <tr v-for="a in list" :key="a.id">
            <td>{{ a.username }}</td>
            <td>{{ a.name }}</td>
            <td><span class="ops-tag blue">{{ a.role }}</span></td>
            <td><span class="ops-tag" :class="a.status === 'active' ? 'green' : 'red'">{{ a.status === 'active' ? '启用' : '禁用' }}</span>{{ a.mustChangePass ? ' · 初始密码' : '' }}</td>
            <td>{{ a.lastLoginAt ? String(a.lastLoginAt).replace('T', ' ').slice(0, 16) : '从未' }}</td>
            <td v-if="isOwner()">
              <button class="ops-btn" :class="a.status === 'active' ? 'danger' : 'ghost'" style="padding: 3px 10px;" @click="toggle(a)">
                {{ a.status === 'active' ? '禁用' : '启用' }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <div class="ops-note">角色权限：owner 全量 · finance 订单/营收/报表 · ops 用户/授权码/报表 · support 用户/订单/概览。所有写操作留审计日志（500 条环形）。</div>
    </div>
  </div>
</template>