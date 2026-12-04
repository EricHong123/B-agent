<script setup lang="ts">
// 运营后台框架：深色侧边栏 + 顶栏（管理员信息/改密/退出）；未登录/会话失效 → /admin/login
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { opsCall, opsToken, clearOpsToken, opsDiagnostics } from '../../opsClient'
import '../ops/ops.css'

const route = useRoute()
const router = useRouter()
const me = ref<any>(null)
const loadErr = ref('')
const showPwd = ref(false)
const oldPwd = ref('')
const newPwd = ref('')
const pwdMsg = ref('')
const diag = ref<any[]>([])
const showDiag = ref(false)

const NAVS = [
  { path: '/admin/dashboard', label: '📊 概览', cap: 'overview' },
  { path: '/admin/users', label: '👥 用户', cap: 'users' },
  { path: '/admin/orders', label: '🧾 订单', cap: 'orders' },
  { path: '/admin/revenue', label: '💰 营收', cap: 'revenue' },
  { path: '/admin/codes', label: '🎫 授权码', cap: 'codes' },
  { path: '/admin/reports', label: '📈 报表', cap: 'reports' },
  { path: '/admin/admins', label: '🔐 管理员', cap: 'admins' }
]
// me 未就绪时先全显（避免导航闪烁），拿到 caps 后再按权限过滤
const visibleNavs = computed(() => {
  if (!me.value) return NAVS
  return NAVS.filter((n) => me.value.caps?.includes('*') || me.value.caps?.includes(n.cap) || n.cap === 'admins')
})

/** 会话就绪：拿到管理员信息才认为登录完成 */
const ready = ref(false)
let retried = false

async function fetchMe() {
  loadErr.value = ''
  const token = opsToken()
  if (!token) {
    // 内存与存储都没有会话 → 明确提示原因，而不是静默弹回登录页
    loadErr.value = '未检测到登录会话（可能因浏览器拦截了本地存储）。请重新登录。'
    ready.value = false
    return
  }
  const r = await opsCall('/me')
  if (r.ok) {
    me.value = r.data.admin
    ready.value = true
    retried = false
    return
  }
  ready.value = false
  if (r.status === 401) {
    // 会话确实失效：清会话并回登录页（这是唯一的自动登出路径）
    clearOpsToken()
    router.replace('/admin/login')
    return
  }
  // 网络错误/5xx：自动重试一次，仍失败则显示重试条，绝不静默登出
  if (!retried) {
    retried = true
    loadErr.value = '暂时连不上服务器，正在重试…'
    window.setTimeout(() => void fetchMe(), 1500)
    return
  }
  loadErr.value = '与服务器的连接中断（不会退出登录），请点击重试。'
}
onMounted(() => {
  void fetchMe()
  window.setInterval(() => { diag.value = opsDiagnostics() }, 2000)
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
          <button class="ops-btn ghost" @click="showDiag = !showDiag">诊断</button>
          <button class="ops-btn ghost" @click="showPwd = !showPwd">修改密码</button>
          <button class="ops-btn danger" @click="logout">退出</button>
        </div>
      </div>
      <div class="ops-content">
        <div v-if="showDiag" class="ops-panel">
          <h3>会话诊断（最近 20 条，不含敏感信息）</h3>
          <div style="font-family: monospace; font-size: 12px; line-height: 1.7; max-height: 260px; overflow: auto;">
            <div v-for="(d, i) in diag" :key="i">{{ d.at }} — {{ d.line }}</div>
            <div v-if="!diag.length" class="ops-note">暂无记录</div>
          </div>
        </div>
        <div v-if="loadErr" class="ops-banner" style="display: flex; justify-content: space-between; align-items: center;">
          <span>⚠️ {{ loadErr }}</span>
          <button class="ops-btn" @click="fetchMe">重试</button>
        </div>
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
        <!-- 会话未就绪时不渲染子页，避免子页各自发请求造成 401 风暴 -->
        <router-view v-if="ready" :me="me" />
        <div v-else-if="!loadErr" class="ops-note" style="padding: 24px;">正在载入运营数据…</div>
      </div>
    </div>
  </div>
</template>