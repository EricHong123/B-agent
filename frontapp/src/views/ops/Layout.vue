<script setup lang="ts">
// 运营后台框架：深色侧边栏 + 顶栏（管理员信息/改密/退出）；未登录/会话失效 → /admin/login
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { opsCall, opsToken, clearOpsToken } from '../../opsClient'
import '../ops/ops.css'

const route = useRoute()
const router = useRouter()
const me = ref<any>(null)
const showPwd = ref(false)
const oldPwd = ref('')
const newPwd = ref('')
const pwdMsg = ref('')

const NAVS = [
  { path: '/admin/dashboard', label: '📊 概览', cap: 'overview' },
  { path: '/admin/users', label: '👥 用户', cap: 'users' },
  { path: '/admin/orders', label: '🧾 订单', cap: 'orders' },
  { path: '/admin/revenue', label: '💰 营收', cap: 'revenue' },
  { path: '/admin/codes', label: '🎫 授权码', cap: 'codes' },
  { path: '/admin/reports', label: '📈 报表', cap: 'reports' },
  { path: '/admin/admins', label: '🔐 管理员', cap: 'admins' }
]
const visibleNavs = NAVS.filter((n) => me.value?.caps?.includes('*') || me.value?.caps?.includes(n.cap) || n.cap === 'admins')

onMounted(async () => {
  if (!opsToken()) { router.replace('/admin/login'); return }
  const r = await opsCall('/me')
  if (!r.ok) { router.replace('/admin/login'); return }
  me.value = r.data.admin
})

async function changePwd() {
  pwdMsg.value = ''
  const r = await opsCall('/change-password', { method: 'POST', body: { oldPassword: oldPwd.value, newPassword: newPwd.value } })
  if (r.ok) { pwdMsg.value = '✅ 密码已修改'; oldPwd.value = ''; newPwd.value = ''; if (me.value) me.value.mustChangePass = false }
  else pwdMsg.value = r.data?.reason === 'weak_password' ? '新密码至少 8 位' : '修改失败（原密码不正确？）'
}

function logout() {
  void opsCall('/logout', { method: 'POST', body: { token: opsToken() } })
  clearOpsToken()
  router.replace('/admin/login')
}
</script>

<template>
  <div class="ops-layout">
    <aside class="ops-side">
      <div class="ops-logo">乐智乐学<small>运营管理平台 v1.13</small></div>
      <nav class="ops-nav">
        <router-link v-for="n in visibleNavs" :key="n.path" :to="n.path" :class="{ on: route.path === n.path }">{{ n.label }}</router-link>
      </nav>
    </aside>
    <div class="ops-main">
      <div class="ops-top">
        <div class="who" v-if="me"><b>{{ me.name }}</b>@{{ me.username }} · {{ me.role }}</div>
        <div style="display: flex; gap: 8px;">
          <button class="ops-btn ghost" @click="showPwd = !showPwd">修改密码</button>
          <button class="ops-btn danger" @click="logout">退出</button>
        </div>
      </div>
      <div class="ops-content">
        <div v-if="showPwd" class="ops-panel">
          <h3>修改密码</h3>
          <div class="ops-form">
            <div class="ops-field"><label>原密码</label><input v-model="oldPwd" class="ops-input" type="password"></div>
            <div class="ops-field"><label>新密码（≥8 位）</label><input v-model="newPwd" class="ops-input" type="password"></div>
            <button class="ops-btn" @click="changePwd">确认修改</button>
          </div>
          <div v-if="pwdMsg" class="ops-note">{{ pwdMsg }}</div>
        </div>
        <div v-if="me?.mustChangePass && !showPwd" class="ops-banner">
          ⚠️ 当前为初始密码，请立即通过右上角「修改密码」更换。
        </div>
        <router-view :me="me" />
      </div>
    </div>
  </div>
</template>