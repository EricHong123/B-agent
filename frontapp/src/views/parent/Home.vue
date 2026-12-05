<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { store, todayStr, toast } from '../../store'
import { guard } from '../../guard'
import { buildReport } from '../../logic'
import { isNative, pushEnable, pushDisable, demoNotify } from '../../native/bridge'
import { clearBackendToken } from '../../backendClient'

async function togglePush(ev: Event) {
  const input = ev.target as HTMLInputElement
  if (input.checked) {
    const r = await pushEnable()
    if (!r.granted) {
      toast(r.available ? '未授予通知权限' : '当前环境暂不支持系统通知')
      input.checked = false
      return
    }
    store.settings.pushEnabled = true
    store.pushToken = r.token || ''
    toast('推送已开启')
    if (!isNative) demoNotify('乐智乐学', '演示：周报已生成，快去家长专区查看吧')
  } else {
    store.settings.pushEnabled = false
    store.pushToken = ''
    await pushDisable()
    toast('推送已关闭')
  }
}

const router = useRouter()
const report = computed(() => buildReport(0))

// v1.11.0 退出登录：清会话与本机监护人/儿童状态（学习记录在服务端账号内，重新登录自动恢复）
function logout() {
  if (!window.confirm('退出后需重新用手机号+验证码登录；学习记录保存在账号里，不会丢失。确定退出吗？')) return
  clearBackendToken()
  store.guardian = null
  store.child = null
  toast('已退出登录')
  router.replace('/parent/login')
}

const usedMin = computed(() => Math.floor(store.daily.usedSec / 60))
const limitMin = computed(() => Math.round(guard.dayLimitSec / 60))
const remainMin = computed(() => Math.max(0, limitMin.value - usedMin.value))

const studyDays = computed(() => {
  const dates = new Set<string>()
  const now = new Date()
  const dow = (now.getDay() + 6) % 7
  const monday = new Date(now)
  monday.setDate(now.getDate() - dow)
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday)
    d.setDate(monday.getDate() + i)
    dates.add(todayStr(d))
  }
  let days = 0
  for (const h of store.history) if (dates.has(h.date) && h.lessons + h.trains > 0) days += 1
  if (dates.has(store.daily.date) && store.daily.lessonsDone + store.daily.trainsDone > 0) days += 1
  return days
})

const entries = [
  { emoji: '📊', label: '学习报告', path: '/parent/report' },
  { emoji: '⏱️', label: '管控设置', path: '/parent/controls' },
  { emoji: '🛡️', label: '健康学习', path: '/parent/wellness' },
  { emoji: '💳', label: '订阅与账单', path: '/parent/subscription' },
  { emoji: '🔒', label: '数据与隐私', path: '/parent/privacy' },
  { emoji: 'ℹ️', label: '关于与合规', path: '/parent/about' }
]
</script>

<template>
  <div class="p-wrap">
    <!-- 进入儿童端入口（原 p-head 右侧按钮；顶栏已升级为 App 级 AppHead） -->
    <button class="btn btn-teal" style="width: 100%; margin-bottom: 12px;" @click="router.push('/kid/map')">进入儿童端</button>

    <div class="status-card" :class="store.membership ? 'member' : 'free'" style="margin-bottom: 12px;">
      <template v-if="store.membership && new Date(store.membership.expiresAt).getTime() > Date.now()">
        🌟 会员生效中 · {{ { monthly: '月卡', quarterly: '季卡', yearly: '年卡' }[store.membership.plan as string] || store.membership.plan }}
        · {{ store.membership.expiresAt.slice(0, 10) }} 到期 · 自动续费{{ store.membership.autoRenew ? '已开启' : '已关闭' }}
      </template>
      <template v-else>
        免费体验中 · 完整体验 U1 全部 6 课 + 每日专注训练（会员权益见「订阅与账单」）
      </template>
    </div>

    <div class="p-card">
      <h3>🔔 学习提醒与报告推送</h3>
      <div class="set-row">
        <span>周报完成 / 学习日提醒</span>
        <label class="switch"><input type="checkbox" :checked="!!store.settings.pushEnabled" @change="togglePush"><span class="sw-track"></span></label>
      </div>
      <div v-if="store.pushToken" class="hint-text">
        推送通道就绪（{{ isNative ? 'FCM' : '浏览器演示通道' }}）：{{ store.pushToken.slice(0, 14) }}…
      </div>
      <div class="hint-text">合规：推送仅面向家长（周报/学习提醒/订阅到期提醒），儿童端不发送任何营销推送（PRD §8.3）。</div>
    </div>

    <div class="p-card">
      <h3>今日情况（{{ store.child ? store.child.nickname : '孩子' }}）</h3>
      <div class="stat-cards">
        <div class="stat-card">
          <div class="stat-num">{{ usedMin }}′</div>
          <div class="stat-label">已用时长 / 上限 {{ limitMin }}′</div>
        </div>
        <div class="stat-card">
          <div class="stat-num">{{ remainMin }}′</div>
          <div class="stat-label">今日剩余</div>
        </div>
        <div class="stat-card">
          <div class="stat-num">{{ store.daily.lessonsDone }}</div>
          <div class="stat-label">今日课程</div>
        </div>
        <div class="stat-card">
          <div class="stat-num">{{ store.daily.trainsDone }}</div>
          <div class="stat-label">今日专注训练</div>
        </div>
      </div>
      <div class="hint-text" style="margin-top: 10px;">
        今日热身：{{ store.daily.warmupDone ? '✅ 已完成（上课有专注加成）' : '未完成' }} ·
        本周学习 {{ studyDays }} 天 · 休息时段 {{ store.controls.curfewEnabled ? store.controls.curfewStart + '–' + store.controls.curfewEnd : '未开启' }}
      </div>
    </div>

    <div class="p-card">
      <h3>本周快照（{{ report.rangeLabel }}）</h3>
      <div class="stat-cards">
        <div class="stat-card"><div class="stat-num">{{ report.lessonsDone }}</div><div class="stat-label">完成课程</div></div>
        <div class="stat-card"><div class="stat-num">{{ report.starsTotal }}</div><div class="stat-label">获得星星</div></div>
        <div class="stat-card"><div class="stat-num">{{ report.trainsDone }}</div><div class="stat-label">专注训练次数</div></div>
        <div class="stat-card"><div class="stat-num">{{ report.totalMin }}′</div><div class="stat-label">累计时长</div></div>
      </div>
      <button class="btn btn-primary" style="width: 100%; margin-top: 12px;" @click="router.push('/parent/report')">查看完整周报 📊</button>
    </div>

    <div class="entry-grid">
      <button v-for="e in entries" :key="e.path" class="entry" @click="router.push(e.path)">
        <span class="e-emoji">{{ e.emoji }}</span>{{ e.label }}
      </button>
    </div>

    <div style="text-align: center; margin-top: 14px;">
      <button class="link-btn" style="color: #b66;" @click="logout">退出登录</button>
    </div>
  </div>
</template>
