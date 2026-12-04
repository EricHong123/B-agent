<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { store } from '../../store'
import { CONFIG } from '../../data/config'
import KidTopBar from '../../components/KidTopBar.vue'
import KidNav from '../../components/KidNav.vue'

const router = useRouter()
const showPin = ref(false)
const pin = ref('')
const pinErr = ref(false)

function checkPin() {
  if (pin.value === CONFIG.demoPin) {
    showPin.value = false
    router.push('/parent/home')
  } else {
    pinErr.value = true
    window.setTimeout(() => { pinErr.value = false; pin.value = '' }, 700)
  }
}
</script>

<template>
  <div class="page">
    <KidTopBar title="⚙️ 设置" />

    <div class="card">
      <div class="set-row">
        <span>🔊 音效</span>
        <label class="switch"><input v-model="store.settings.sfx" type="checkbox"><span class="sw-track"></span></label>
      </div>
      <div class="set-row">
        <span>🗣️ 语音引导</span>
        <label class="switch"><input v-model="store.settings.voice" type="checkbox"><span class="sw-track"></span></label>
      </div>
      <div class="set-row">
        <span>🎵 背景音乐 <span class="hint-text">（示例：原型未实装）</span></span>
        <label class="switch"><input v-model="store.settings.music" type="checkbox" disabled><span class="sw-track"></span></label>
      </div>
    </div>

    <div class="card">
      <div class="plan-title">⏱ 时长规则（只读）</div>
      <div class="set-row"><span>单次时长上限</span><b>{{ store.controls.sessionLimitMin }} 分钟</b></div>
      <div class="set-row"><span>每日累计上限</span><b>{{ store.controls.dailyLimitMin }} 分钟</b></div>
      <div class="set-row"><span>休息时段</span><b>{{ store.controls.curfewEnabled ? `${store.controls.curfewStart} – ${store.controls.curfewEnd}` : '未开启' }}</b></div>
      <div class="note-card">时长规则需要修改时，请家长在「家长专区 → 管控设置」中调整。儿童端没有可绕过管控的入口（PRD §3.1 红线）。</div>
    </div>

    <div class="card">
      <div class="plan-title">ℹ️ 关于</div>
      <div class="hint-text" style="line-height: 2;">
        {{ CONFIG.ageTip }}<br>
        {{ CONFIG.filing.eduRecord }}<br>
        {{ CONFIG.filing.icp }}<br>
        版本 {{ CONFIG.version }}
      </div>
      <button class="btn btn-ghost" style="width: 100%; margin-top: 10px;" @click="router.push('/parent/about')">查看完整合规信息</button>
    </div>

    <button class="btn btn-danger btn-big" @click="showPin = true">🚪 退出到家长专区</button>

    <div v-if="showPin" class="modal-mask" @click.self="showPin = false">
      <div class="modal-card" style="text-align: center;">
        <h3>家长验证</h3>
        <p class="hint-text">请输入监护密码（原型演示密码：{{ CONFIG.demoPin }}）</p>
        <input
          v-model="pin"
          class="input"
          :class="{ shake: pinErr }"
          type="password"
          inputmode="numeric"
          maxlength="8"
          placeholder="监护密码"
          style="text-align: center; font-size: 22px; letter-spacing: 10px;"
        >
        <button class="btn btn-primary btn-big" style="margin-top: 12px;" @click="checkPin">确认</button>
      </div>
    </div>

    <KidNav active="settings" />
  </div>
</template>
