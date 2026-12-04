<script setup lang="ts">
// 运营管理平台登录（v1.13.0）：独立管理员账号体系，与用户 App 完全分离
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { opsCall, saveOpsToken } from '../../opsClient'

const router = useRouter()
const username = ref('')
const password = ref('')
const busy = ref(false)
const err = ref('')

async function submit() {
  if (!username.value.trim() || !password.value) { err.value = '请输入用户名与密码'; return }
  busy.value = true
  err.value = ''
  const r = await opsCall('/login', { method: 'POST', body: { username: username.value.trim(), password: password.value } })
  busy.value = false
  if (r.ok && r.data?.token) {
    saveOpsToken(r.data.token)
    router.replace('/admin/dashboard')
  } else if (r.status === 423) {
    err.value = `尝试次数过多，请 ${r.data?.retryInSec ?? 600} 秒后再试`
  } else if (r.status === 0) {
    err.value = '无法连接服务，请稍后重试'
  } else {
    err.value = '用户名或密码不正确'
  }
}
</script>

<template>
  <div class="ops-login-wrap">
    <div class="ops-login-card">
      <h2>乐智乐学 · 运营管理平台</h2>
      <div class="sub">内部系统 — 仅限授权运营人员访问</div>
      <div class="ops-field">
        <label>用户名</label>
        <input v-model="username" class="ops-input" autocomplete="username" placeholder="管理员用户名">
      </div>
      <div class="ops-field">
        <label>密码</label>
        <input v-model="password" class="ops-input" type="password" autocomplete="current-password" placeholder="••••••••" @keyup.enter="submit">
      </div>
      <button class="ops-btn" style="width: 100%;" :disabled="busy" @click="submit">{{ busy ? '登录中…' : '登录' }}</button>
      <div v-if="err" class="ops-err">{{ err }}</div>
    </div>
  </div>
</template>