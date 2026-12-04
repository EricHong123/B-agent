<script setup lang="ts">
// 儿童端「会员门」：付费内容 / 免费额度用尽时弹出。
// 转化路径：儿童 → [我是爸爸妈妈] → 监护密码（服务端裁决）→ 家长订阅页。
// 红线合规：儿童端不出现任何价格/支付动作，支付只发生在家长端（PRD §3.3）。
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { IS_DEV } from '../data/config'
import { verifyParentPin } from '../backendClient'
import { track, EV } from '../track'

const props = defineProps<{ show: boolean; reason: 'member' | 'daily' }>()
const emit = defineEmits(['close'])

const router = useRouter()
const pinMode = ref(false)
const pin = ref('')
const pinErr = ref(false)
const checking = ref(false)
const errText = ref('')

// 曝光埋点由各调用方上报（带 surface 上下文），此处只负责重置内部状态
watch(() => props.show, (v) => {
  if (v) {
    pinMode.value = false
    pin.value = ''
    errText.value = ''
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
      <template v-else>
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
      </template>
    </div>
  </div>
</template>
