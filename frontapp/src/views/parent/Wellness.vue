<script setup lang="ts">
// P05+ 健康学习页（v2.1 P2-01，v2 蓝图 §3 P2）：把服务端权威的护栏数据做成「健康学习」信任页——
// 今日/本周用量 vs 护栏、护栏配置、执行记录（guardLog 拦截留痕 + controlLog 变更留痕）、合规承诺。
// 红线：全部文案为客观陈述，无功效承诺；执行记录无 PII（仅时间戳+类别）；数据 100% 服务端来源。
import { ref, computed, onMounted } from 'vue'
import { backendOnline, apiCall } from '../../backendClient'
import { store } from '../../store'
import { LESSONS } from '../../data/lessons'
import { track, EV } from '../../track'

// ---- v2.1 P2-02 线下亲子时光：完课延伸卡 + 本地打卡 ----
// 合规红线：打卡记录仅存本设备 localStorage，零 UGC、零云端上传
const OFFLINE_KEY = 'lezhi_offline_cards_v1'
function loadChecked(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(OFFLINE_KEY) || '{}') } catch { return {} }
}
const checked = ref<Record<string, string>>(loadChecked())
const offlineCards = computed(() => {
  const recs = store.lessonRecords || {}
  return LESSONS
    .filter((l) => l.offlineCard && recs[l.id])
    .sort((a, b) => String(recs[b.id]?.completedAt || '').localeCompare(String(recs[a.id]?.completedAt || '')))
    .slice(0, 6)
})
const checkedCount = computed(() => offlineCards.value.filter((l) => checked.value[l.id]).length)
function toggleCheck(id: string) {
  const next = { ...checked.value }
  if (next[id]) delete next[id]
  else next[id] = new Date().toISOString()
  checked.value = next
  try { localStorage.setItem(OFFLINE_KEY, JSON.stringify(next)) } catch { /* 存储满：本次会话内仍生效 */ }
}

// ---- v2.2 P5-02 心情天气：儿童端心情命名的本地叙述性聚合 ----
// 合规红线：心情值仅存儿童侧本设备（lezhi_mood_v1），不进画像、不跨档案、零云端上传；
// 展示为天气隐喻叙述（非诊断），持续低落引导与家长沟通。
const MOOD_WEATHER: Record<string, { emoji: string; label: string }> = {
  happy: { emoji: '🌞', label: '晴天' },
  calm: { emoji: '⛅', label: '多云转晴' },
  tired: { emoji: '🌧️', label: '小雨' },
  grumpy: { emoji: '⛈️', label: '雷雨' }
}
const moodWeek = computed(() => {
  let log: Record<string, string> = {}
  try { log = JSON.parse(localStorage.getItem('lezhi_mood_v1') || '{}') } catch { return [] }
  const days: string[] = []
  for (let i = 6; i >= 0; i--) days.push(new Date(Date.now() - i * 86400 * 1000).toISOString().slice(0, 10))
  return days.filter((d) => log[d] && MOOD_WEATHER[log[d]]).map((d) => ({ date: d, ...MOOD_WEATHER[log[d]] }))
})
const moodNarrative = computed(() => {
  const list = moodWeek.value
  if (list.length < 2) return ''
  const counts: Record<string, number> = {}
  for (const m of list) counts[m.label] = (counts[m.label] || 0) + 1
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]
  const gloomy = list.filter((m) => m.label === '小雨' || m.label === '雷雨').length
  return `最近 7 天有 ${list.length} 天记录了心情，最常见的是「${top}」。` +
    (gloomy >= 2 ? '有几天下雨打雷也正常——如果连续几天都不开心，不妨和孩子聊聊学校里的事。' : '整体状态不错，继续保持就好。')
})

const state = ref<any>(null) // /state：controls/daily/controlLog/guardLog（服务端权威）
const report = ref<any>(null) // /report 本周窗口 + streak

// 离线降级：本地 store 镜像（controls/daily 同构）；执行记录与周聚合需在线
const controls = computed(() => state.value?.controls || store.controls)
const daily = computed(() => state.value?.daily || store.daily)
const usedMin = computed(() => Math.round((daily.value?.usedSec || 0) / 60))
const dailyLimit = computed(() => controls.value?.dailyLimitMin ?? 40)
const sessionLimit = computed(() => controls.value?.sessionLimitMin ?? 20)
const eyeCareMin = computed(() => controls.value?.eyeCareMin ?? 20)
const usedPct = computed(() => Math.min(100, Math.round((usedMin.value / Math.max(1, dailyLimit.value)) * 100)))
const barColor = computed(() => (usedPct.value >= 90 ? '#e05555' : usedPct.value >= 70 ? '#ff9f43' : '#2ec4a5'))

const GUARD_TEXT: Record<string, string> = {
  curfew: '宵禁时段外的学习尝试被服务端拦截',
  outside_week: '非学习日的学习尝试被服务端拦截',
  daily_limit: '超过每日时长上限的学习尝试被服务端拦截',
  duration_too_short: '过短时长的结算被拒绝（防刷）',
  run_log_required: '无逐题留痕的结算被拒绝（防刷）'
}
const guardLog = computed<any[]>(() => [...(state.value?.guardLog || [])].reverse().slice(0, 10))
const controlLog = computed<any[]>(() => [...(state.value?.controlLog || [])].reverse().slice(0, 5))
const DAY_NAMES = ['日', '一', '二', '三', '四', '五', '六']
const weeklyDaysText = computed(() => {
  const wd = controls.value?.weeklyDays
  if (!Array.isArray(wd) || wd.length >= 7) return '每天'
  return wd.map((d: number) => DAY_NAMES[d]).join('、')
})
const curfewText = computed(() => {
  const c = controls.value
  if (!c?.curfewEnabled) return '未开启'
  return `${c.curfewStart}–${c.curfewEnd}`
})

async function load() {
  if (!backendOnline()) return
  const [s, r] = await Promise.all([apiCall('/state'), apiCall('/report?range=week&offset=0')])
  if (s.ok && s.data) state.value = s.data
  if (r.ok && r.data) report.value = r.data
}

onMounted(() => {
  track(EV.wellnessView, { online: backendOnline() })
  void load()
})
</script>

<template>
  <div class="p-wrap">
    <!-- 今日用量与护栏 -->
    <div class="p-card">
      <h3>今日用量与护栏</h3>
      <div style="display: flex; justify-content: space-between; font-size: 13px; font-weight: 800; margin-bottom: 6px;">
        <span>{{ usedMin }} / {{ dailyLimit }} 分钟</span>
        <span style="color: #667;">{{ usedPct }}%</span>
      </div>
      <div class="bar-track" style="height: 14px;">
        <div class="bar-fill" :style="{ width: usedPct + '%', background: barColor }"></div>
      </div>
      <div class="hint-text" style="margin-top: 6px;">
        单次上限 {{ sessionLimit }} 分钟 · 护眼提醒 {{ eyeCareMin }} 分钟 · 达上限后儿童端强制收尾（服务端裁决，不可绕过）
      </div>
      <div class="stat-cards" style="margin-top: 12px;">
        <div class="stat-card"><div class="stat-num">{{ daily?.lessonsDone ?? 0 }}</div><div class="stat-label">今日完成课程</div></div>
        <div class="stat-card"><div class="stat-num">{{ daily?.trainsDone ?? 0 }}</div><div class="stat-label">今日训练次数</div></div>
        <div class="stat-card"><div class="stat-num">{{ daily?.sessions ?? 0 }}</div><div class="stat-label">今日会话数</div></div>
      </div>
    </div>

    <!-- 本周达成（需在线：服务端聚合口径） -->
    <div v-if="report" class="p-card">
      <h3>本周护栏达成（{{ report.rangeLabel }}）</h3>
      <div class="stat-cards">
        <div class="stat-card"><div class="stat-num">{{ report.studyDays }}</div><div class="stat-label">学习天数</div></div>
        <div class="stat-card"><div class="stat-num">{{ report.totalMin }}′</div><div class="stat-label">总时长（分钟）</div></div>
        <div class="stat-card"><div class="stat-num">{{ report.streak?.current ?? 0 }}</div><div class="stat-label">连续学习天数</div></div>
        <div class="stat-card"><div class="stat-num">{{ report.streak?.daysGoalMet7 ?? 0 }}/7</div><div class="stat-label">每日小目标达成</div></div>
      </div>
      <div class="hint-text" style="margin-top: 8px;">
        所有学习都发生在时间护栏内；小目标（{{ report.streak?.goalMin ?? 15 }} 分钟）是正向建议，可在管控页调整。
      </div>
    </div>

    <!-- 线下亲子时光（v2.1 P2-02：低屏幕延伸卡 + 本地打卡） -->
    <div v-if="offlineCards.length" class="p-card">
      <h3>线下亲子时光（低屏幕延伸）</h3>
      <div class="hint-text" style="margin-bottom: 8px;">
        根据孩子已完成的课程生成 10 分钟离线任务；打卡记录仅保存在本设备，不上传云端。
      </div>
      <div v-for="l in offlineCards" :key="l.id" class="order-row" style="align-items: center; gap: 8px;">
        <span style="flex: 1; font-size: 13px;">{{ l.offlineCard!.emoji }} {{ l.offlineCard!.title }}<span style="color: #99a; font-size: 11px;"> · {{ l.title }}</span></span>
        <button
          class="btn"
          :class="checked[l.id] ? 'btn-primary' : 'btn-ghost'"
          style="min-height: 30px; font-size: 12px; padding: 3px 12px; border-radius: 10px;"
          @click="toggleCheck(l.id)"
        >{{ checked[l.id] ? '✓ 已打卡' : '打卡' }}</button>
      </div>
      <div class="hint-text" style="margin-top: 8px;">
        已打卡 {{ checkedCount }}/{{ offlineCards.length }} 张 · 每张卡 = 一次 10 分钟的屏幕外亲子时光
      </div>
    </div>

    <!-- 心情天气（v2.2 P5-02：本地记录叙述性聚合；不进画像、零上传） -->
    <div v-if="moodWeek.length" class="p-card">
      <h3>心情天气（近 7 天）</h3>
      <div class="order-row" style="flex-wrap: wrap; gap: 6px;">
        <span v-for="m in moodWeek" :key="m.date" :title="m.date">{{ m.emoji }}</span>
      </div>
      <div class="hint-text" style="margin-top: 8px;">{{ moodNarrative || '记录还不满两天，再等等就有小结啦。' }}</div>
      <div class="hint-text" style="margin-top: 4px;">心情记录只保存在这台设备上，不会上传，也不会进入学习画像。</div>
    </div>

    <!-- 护栏配置 -->
    <div class="p-card">
      <h3>护栏配置</h3>
      <div class="order-row"><span>单次时长上限</span><span>{{ sessionLimit }} 分钟（安全上限 {{ Math.round(sessionLimit * 1.25) }} 分钟）</span></div>
      <div class="order-row"><span>每日时长上限</span><span>{{ dailyLimit }} 分钟（安全上限 {{ Math.round(dailyLimit * 1.25) }} 分钟）</span></div>
      <div class="order-row"><span>护眼提醒</span><span>{{ eyeCareMin }} 分钟</span></div>
      <div class="order-row"><span>宵禁时段</span><span>{{ curfewText }}</span></div>
      <div class="order-row"><span>学习日</span><span>{{ weeklyDaysText }}</span></div>
      <div class="note-card">
        护栏参数不可高于安全默认值的 125%（单次 ≤25 分钟 / 每日 ≤50 分钟，服务端强制）；所有变更实时留痕（见下）。
      </div>
    </div>

    <!-- 执行记录（服务端权威；离线不可见） -->
    <div class="p-card">
      <h3>执行记录</h3>
      <template v-if="state">
        <div v-if="!guardLog.length" class="hint-text">暂无拦截记录——时长与防刷护栏一直得到遵守 ✅</div>
        <div v-for="(g, i) in guardLog" :key="i" class="order-row">
          <span>{{ g.ts.slice(5, 16).replace('T', ' ') }}</span>
          <span>{{ GUARD_TEXT[g.kind] || g.kind }}</span>
        </div>
        <div v-if="controlLog.length" style="margin-top: 10px;">
          <div style="font-size: 13px; font-weight: 800; margin-bottom: 4px;">护栏变更（近期）</div>
          <div v-for="(c, i) in controlLog" :key="i" class="order-row">
            <span>{{ c.ts.slice(5, 16).replace('T', ' ') }} · {{ c.key }}</span>
            <span>{{ JSON.stringify(c.from) }} → {{ JSON.stringify(c.to) }}</span>
          </div>
        </div>
      </template>
      <div v-else class="hint-text">执行记录与变更留痕需联网从服务端获取（权威来源，无本地副本可篡改）。</div>
    </div>

    <!-- 合规承诺 -->
    <div class="p-card">
      <h3>我们的承诺</h3>
      <div class="hint-text" style="line-height: 2;">
        🚫 全产品零广告、无任何外链游戏<br>
        👧 儿童端零支付入口（购买与兑换只在家长端完成）<br>
        🪙 「乐智币」为纯虚拟激励，无现金价值、无抽奖<br>
        ⏱️ 时长护栏由服务端强制，儿童端不可绕过<br>
        🔒 数据最小化：埋点不含个人信息；删除账户 SLA ≤15 个工作日<br>
        📊 报告仅描述客观趋势，不做功效承诺、不含跨年龄常模
      </div>
    </div>
  </div>
</template>