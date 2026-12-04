<script setup lang="ts">
// 儿童端「会员门」：付费内容 / 免费额度用尽时弹出。
// 转化路径：儿童 → [我是爸爸妈妈] → 监护密码（服务端裁决）→ 家长订阅页。
// 红线合规：儿童端不出现任何价格/支付动作，支付只发生在家长端（PRD §3.3）。
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { IS_DEV } from '../data/config'
import { store, toast } from '../store'
import { verifyParentPin, apiCall, backendOnline, getBackendToken } from '../backendClient'
import { track, EV } from '../track'

const props = defineProps<{ show: boolean; reason: 'member' | 'daily' }>()
const emit = defineEmits(['close'])

const router = useRouter()
const pinMode = ref(false)
const pin = ref('')
const pinErr = ref(false)
const checking = ref(false)
const errText = ref('')

// ---- 监护密码找回（短信验证码验证后重置，服务端裁决）----
const recovery = ref(false)
const rPhone = ref('')
const rCode = ref('')
const rPin = ref('')
const rPin2 = ref('')
const rBusy = ref(false)
const rCooldown = ref(0)

function openRecovery() {
  rPhone.value = store.guardian?.phone || ''
  rCode.value = ''
  rPin.value = ''
  rPin2.value = ''
  recovery.value = true
}

async function sendRCode() {
  if (!/^1\d{10}$/.test(rPhone.value)) { toast('请输入注册时的手机号'); return }
  if (rCooldown.value > 0 || rBusy.value) return
  rBusy.value = true
  const r = await apiCall('/auth/send-code', { method: 'POST', body: { phone: rPhone.value } })
  rBusy.value = false
  if (r.ok) {
    // 沙箱把验证码放进短信内容（hint）；正式环境码只进短信，不回传
    const smsText = IS_DEV && r.data?.hint ? r.data.hint : '验证码已发送，请注意查收'
    toast(smsText)
    const m = smsText.match(/\d{6}/)
    if (m) rCode.value = m[0] // 沙箱便利：自动填入；正式环境无此值，家长手动输入
    rCooldown.value = 60
    const t = window.setInterval(() => { rCooldown.value -= 1; if (rCooldown.value <= 0) window.clearInterval(t) }, 1000)
  } else if (r.status === 404) {
    toast('该手机号尚未注册')
  } else if (r.status === 429) {
    toast('发送过于频繁，请稍后再试')
  } else {
    toast('发送失败，请稍后重试')
  }
}

async function doReset() {
  if (!/^\d{4,6}$/.test(rPin.value)) { toast('新密码须为 4–6 位数字'); return }
  if (rPin.value !== rPin2.value) { toast('两次输入的新密码不一致'); return }
  if (!rCode.value.trim()) { toast('请输入短信验证码'); return }
  if (!getBackendToken() && !backendOnline()) { toast('找回需要联网'); return }
  rBusy.value = true
  const r = await apiCall('/auth/reset-pin', {
    method: 'POST',
    body: { phone: rPhone.value, code: rCode.value.trim(), newPin: rPin.value }
  })
  rBusy.value = false
  if (r.ok) {
    track(EV.gatePin, { result: 'reset_ok', reason: props.reason })
    toast('密码已重置，请用新密码进入家长专区')
    recovery.value = false
    pin.value = ''
  } else if (r.status === 401) {
    toast(r.data?.reason === 'code_expired_or_locked' ? '验证码已过期或尝试过多，请重新获取' : '验证码不正确')
  } else if (r.status === 404) {
    toast('该手机号尚未注册')
  } else {
    toast('重置失败，请稍后重试')
  }
}

// 曝光埋点由各调用方上报（带 surface 上下文），此处只负责重置内部状态
watch(() => props.show, (v) => {
  if (v) {
    pinMode.value = false
    pin.value = ''
    errText.value = ''
    recovery.value = false
  }
})

async function checkPin() {
  if (checking.value) return
  checking.value = true
  const r = await verifyParentPin(pin.value)
  checking.value = false
  if (r.ok) {
    track(EV.gatePin, { result: 'ok', reason: props.reason })
    emit('close')
    router.push('/parent/subscription')
    return
  }
  track(EV.gatePin, { result: 'fail', reason: props.reason })
  errText.value = r.reason === 'locked'
    ? `错误次数过多，请 ${Math.ceil((r.retryInSec || 600) / 60)} 分钟后再试`
    : r.reason === 'offline'
      ? '暂时无法连接服务验证密码，请检查网络'
      : r.reason === 'pin_not_set'
        ? '尚未设置监护密码，请家长重新注册'
        : '监护密码不正确'
  pinErr.value = true
  window.setTimeout(() => { pinErr.value = false; pin.value = '' }, 900)
}
</script>

<template>
  <div v-if="show" class="modal-mask">
    <div class="modal-card gate-card" style="text-align: center;">
      <div class="gate-crown">👑</div>
      <h3>{{ reason === 'daily' ? '今天的免费额度用完啦' : '这是会员专属内容' }}</h3>
      <p class="hint-text" style="margin: 8px 0 4px;">
        <template v-if="reason === 'daily'">
          免费体验每天可以上 1 节课、练 1 次专注训练。<br>开通会员后课程随便学、训练不限量！
        </template>
        <template v-else>
          U2 图形与空间、U3 逻辑与推理是会员内容包，<br>还有 6×6 挑战、高阶追踪等高级训练哦。
        </template>
      </p>
      <p class="gate-safe-note">🔒 只有爸爸妈妈才能开通 · 儿童端没有任何支付入口</p>

      <template v-if="!pinMode">
        <button class="btn btn-primary btn-big" style="margin-top: 10px;" @click="pinMode = true; track(EV.paywallView, { reason, step: 'pin_open' })">
          我是爸爸妈妈
        </button>
        <button class="btn btn-ghost btn-big" @click="emit('close')">先不用了</button>
      </template>
      <template v-else-if="!recovery">
        <p class="hint-text" style="margin: 10px 0 6px;">
          请输入监护密码<template v-if="IS_DEV">（开发环境演示密码：1234）</template>
        </p>
        <input
          v-model="pin"
          class="gate-pin-input" :class="{ shake: pinErr }"
          type="password" inputmode="numeric" maxlength="6"
          placeholder="••••"
          :disabled="checking"
          @keyup.enter="checkPin"
        />
        <p v-if="errText" class="hint-text" style="color: #e05555; margin: 6px 0 0;">{{ errText }}</p>
        <div style="display: flex; gap: 10px; margin-top: 12px;">
          <button class="btn btn-ghost" style="flex: 1;" @click="emit('close')">取消</button>
          <button class="btn btn-primary" style="flex: 1;" :disabled="checking" @click="checkPin">{{ checking ? '验证中…' : '确认' }}</button>
        </div>
        <button class="link-btn" style="margin-top: 10px;" @click="openRecovery">忘记监护密码？</button>
      </template>

      <template v-else>
        <p class="hint-text" style="margin: 10px 0 6px;">找回监护密码：验证注册手机号后设置新密码</p>
        <div class="field" style="text-align: left; margin-bottom: 8px;">
          <input v-model="rPhone" class="input" inputmode="numeric" maxlength="11" placeholder="注册时的手机号">
        </div>
        <div style="display: flex; gap: 8px; margin-bottom: 8px;">
          <input v-model="rCode" class="input" inputmode="numeric" maxlength="6" placeholder="短信验证码" style="flex: 1; min-width: 0;">
          <button class="btn btn-ghost" :disabled="rBusy || rCooldown > 0" style="flex: none;" @click="sendRCode">
            {{ rCooldown > 0 ? `${rCooldown}s` : (rBusy ? '发送中…' : '获取验证码') }}
          </button>
        </div>
        <div class="field" style="text-align: left; margin-bottom: 8px;">
          <input v-model="rPin" class="input" inputmode="numeric" maxlength="6" type="password" placeholder="新监护密码（4–6 位数字）">
        </div>
        <div class="field" style="text-align: left; margin-bottom: 4px;">
          <input v-model="rPin2" class="input" inputmode="numeric" maxlength="6" type="password" placeholder="再次输入新密码">
        </div>
        <div style="display: flex; gap: 10px; margin-top: 12px;">
          <button class="btn btn-ghost" style="flex: 1;" @click="recovery = false">返回</button>
          <button class="btn btn-primary" style="flex: 1;" :disabled="rBusy" @click="doReset">{{ rBusy ? '提交中…' : '重置密码' }}</button>
        </div>
      </template>
    </div>
  </div>
</template>
