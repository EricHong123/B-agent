<script setup lang="ts">
// v1.11.0 家长端登录（老用户回归）：手机号 + 验证码 → 恢复账号档案（guardian/child 服务端权威）→ 分流。
// 与注册共用验证码链路；账号档案只存脱敏信息（后端 saveAccountProfile 白名单裁剪）。
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { store, toast } from '../../store'
import { apiCall, saveBackendToken, probeBackend } from '../../backendClient'
import { pullState } from '../../sync'
import { IS_DEV } from '../../data/config'
import { track, EV } from '../../track'

const router = useRouter()
const phone = ref('')
const code = ref('')
const busy = ref(false)
const sending = ref(false)
const cooldown = ref(0)

async function sendCode() {
  if (!/^1\d{10}$/.test(phone.value)) { toast('请输入正确的 11 位手机号'); return }
  if (cooldown.value > 0 || sending.value) return
  sending.value = true
  const r = await apiCall('/auth/send-code', { method: 'POST', body: { phone: phone.value } })
  sending.value = false
  if (r.ok) {
    toast(IS_DEV && r.data?.hint ? r.data.hint : '验证码已发送，请注意查收（10 分钟内有效）')
    cooldown.value = 60
    const t = window.setInterval(() => { cooldown.value -= 1; if (cooldown.value <= 0) window.clearInterval(t) }, 1000)
  } else if (r.status === 429) {
    toast('发送过于频繁，请稍后再试')
  } else {
    toast('验证码发送失败，请稍后重试')
  }
}

async function submit() {
  if (!/^1\d{10}$/.test(phone.value)) { toast('请输入正确的 11 位手机号'); return }
  if (!code.value.trim()) { toast('请输入短信验证码'); return }
  busy.value = true
  if (!(await probeBackend())) {
    busy.value = false
    toast('当前无法连接服务，请稍后重试')
    return
  }
  const v = await apiCall('/auth/verify', { method: 'POST', body: { phone: phone.value, code: code.value.trim() } })
  if (!v.ok || !v.data?.token) {
    busy.value = false
    toast('验证码不正确或已过期，请重新获取')
    return
  }
  saveBackendToken(v.data.token, phone.value)
  await pullState() // 服务端权威状态 + 账号档案（guardian/child）恢复
  // 无 PII：只记结果，不记手机号
  track(EV.onboardStep, { step: 'login_done', result: store.guardian?.consent ? 'ok' : 'need_signup' })
  busy.value = false
  if (store.guardian?.consent && store.child) {
    toast('欢迎回来！')
    router.replace('/parent/home')
  } else if (store.guardian?.consent) {
    toast('登录成功，请补全儿童档案')
    router.replace('/parent/profile')
  } else {
    toast('该手机号还没有完成注册，请按引导完成')
    router.replace(`/parent/signup?phone=${encodeURIComponent(phone.value)}`)
  }
}
</script>

<template>
  <div class="p-wrap">
    <div class="p-card">
      <h3>🔑 家长登录</h3>
      <div class="hint-text" style="margin-bottom: 10px;">已注册家长：用手机号 + 验证码登录，学习记录自动恢复。</div>
      <div class="field">
        <label>监护人手机号</label>
        <input v-model="phone" class="input" inputmode="numeric" maxlength="11" placeholder="请输入 11 位手机号">
      </div>
      <div class="field">
        <label>短信验证码</label>
        <div style="display: flex; gap: 8px;">
          <input v-model="code" class="input" inputmode="numeric" maxlength="6" placeholder="6 位验证码">
          <button class="btn btn-ghost" :disabled="sending || cooldown > 0" @click="sendCode">
            {{ cooldown > 0 ? `${cooldown}s 后重发` : (sending ? '发送中…' : '获取验证码') }}
          </button>
        </div>
        <div v-if="IS_DEV" class="hint-text">开发环境：验证码见 Toast 提示（沙箱模式）</div>
      </div>
      <button class="btn btn-primary" style="width: 100%;" :disabled="busy" @click="submit">
        {{ busy ? '登录中…' : '登录' }}
      </button>
      <div class="hint-text" style="margin-top: 10px; text-align: center;">
        还没有账号？<button class="link-btn" @click="router.push('/parent/signup')">去注册（含监护人同意）</button>
      </div>
      <div v-if="IS_DEV" class="hint-text" style="margin-top: 6px;">
        <button class="link-btn" @click="router.push('/parent/signup')">忘记注册流程？开发环境可直接重走注册</button>
      </div>
    </div>
  </div>
</template>