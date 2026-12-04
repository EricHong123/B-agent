<script setup lang="ts">
// 运营管理平台登录（v1.13.0）：独立管理员账号体系，与用户 App 完全分离
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { opsCall, saveOpsToken, opsStorageAvailable, opsToken } from '../../opsClient'

const router = useRouter()
const username = ref('')
const password = ref('')
const busy = ref(false)
const err = ref('')
const noStore = ref(false)

onMounted(() => {
  noStore.value = !opsStorageAvailable()
  // 已有会话直接进后台（避免重复登录）
  if (opsToken()) router.replace('/admin/dashboard')
})

async function submit() {
  if (!username.value.trim() || !password.value) { err.value = '请输入用户名与密码'; return }
  busy.value = true
  err.value = ''
  const r = await opsCall('/login', { method: 'POST', body: { username: username.value.trim(), password: password.value } })
  busy.value = false
  if (r.ok && r.data?.token) {
    saveOpsToken(r.data.token)
    // 跳转后由 Layout 校验会话；失败也不会停在死路（会回到本页并提示）
    await router.replace('/admin/dashboard')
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
      <div v-if="noStore" class="ops-note" style="margin-top: 10px;">
        ⚠️ 当前浏览器阻止了本地存储（常见于内嵌预览/隐私模式）：登录后可正常使用，
        但刷新或重开页面需要重新登录。建议在新标签页打开本系统。
      </div>
    </div>
  </div>
</template>