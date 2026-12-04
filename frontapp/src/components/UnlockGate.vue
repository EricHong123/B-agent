<script setup lang="ts">
// 儿童端「会员门」：付费内容 / 免费额度用尽时弹出。
// 转化路径：儿童 → [我是爸爸妈妈] → 监护密码（原型 1234）→ 家长订阅页。
// 红线合规：儿童端不出现任何价格/支付动作，支付只发生在家长端（PRD §3.3）。
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { CONFIG } from '../data/config'
import { track, EV } from '../track'

const props = defineProps<{ show: boolean; reason: 'member' | 'daily' }>()
const emit = defineEmits(['close'])

const router = useRouter()
const pinMode = ref(false)
const pin = ref('')
const pinErr = ref(false)

// 曝光埋点由各调用方上报（带 surface 上下文），此处只负责重置内部状态
watch(() => props.show, (v) => {
  if (v) {
    pinMode.value = false
    pin.value = ''
  }
})

function checkPin() {
  if (pin.value === CONFIG.demoPin) {
    track(EV.gatePin, { result: 'ok', reason: props.reason })
    emit('close')
    router.push('/parent/subscription')
  } else {
    track(EV.gatePin, { result: 'fail', reason: props.reason })
    pinErr.value = true
    window.setTimeout(() => { pinErr.value = false; pin.value = '' }, 700)
  }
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
        <p class="hint-text" style="margin: 10px 0 6px;">请输入监护密码（原型演示密码：{{ CONFIG.demoPin }}）</p>
        <input
          v-model="pin"
          class="gate-pin-input" :class="{ shake: pinErr }"
          type="password" inputmode="numeric" maxlength="4"
          placeholder="••••"
          @keyup.enter="checkPin"
        />
        <div style="display: flex; gap: 10px; margin-top: 12px;">
          <button class="btn btn-ghost" style="flex: 1;" @click="emit('close')">取消</button>
          <button class="btn btn-primary" style="flex: 1;" @click="checkPin">确认</button>
        </div>
      </template>
    </div>
  </div>
</template>
