<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { buildReport } from '../../logic'
import { track, EV } from '../../track'
import { backendOnline, apiCall } from '../../backendClient'

const weekOffset = ref(0)
// v1.3.0 P3：周/月两种聚合粒度（month 复用 offset=0；月报字段由服务端增补）
const mode = ref<'week' | 'month'>('week')
const report = ref(buildReport(0))
const trendMax = computed(() => Math.max(30, ...report.value.trend.map((t) => t.best ?? 0)))
const focusMax = computed(() => Math.max(5, ...(report.value.focusDaily || []).map((d) => d.min ?? 0)))

function pickWeek(o: number) { mode.value = 'week'; weekOffset.value = o }
function pickMonth() { mode.value = 'month' }
const MASTERY_TEXT: Record<string, string> = { mastered: '已掌握', learning: '进行中', weak: '待加强' }
const masteryText = (m: any) => MASTERY_TEXT[m.mastery] || '暂无数据'
const masteryBg = (m: any) =>
  m.mastery === 'mastered' ? '#e8f8ee' : m.mastery === 'learning' ? '#fff6e5' : m.mastery === 'weak' ? '#fdeeee' : '#f2f4f7'

// 后端在线时用服务端聚合报告（P04 权威口径）；离线兜底本地模板计算（仅周报，无 v1.3.0 增补字段）
async function loadReport() {
  if (backendOnline()) {
    const qs = mode.value === 'month' ? 'range=month&offset=0' : `range=week&offset=${weekOffset.value}`
    const r = await apiCall(`/report?${qs}`)
    if (r.ok && r.data) {
      report.value = r.data
      return
    }
  }
  report.value = buildReport(weekOffset.value)
}

onMounted(() => {
  track(EV.reportView, { range: report.value.rangeLabel, weekOffset: weekOffset.value })
  void loadReport()
})
watch([weekOffset, mode], () => void loadReport())
</script>

<template>
  <div class="p-wrap">
    <div class="week-switch">
      <button class="btn week-btn" :class="{ 'btn-primary': mode === 'week' && weekOffset === 0 }" @click="pickWeek(0)">本周</button>
      <button class="btn week-btn" :class="{ 'btn-primary': mode === 'week' && weekOffset === 1 }" @click="pickWeek(1)">上周</button>
      <button class="btn week-btn" :class="{ 'btn-primary': mode === 'month' }" @click="pickMonth">本月</button>
    </div>
    <div class="center-note">统计区间：{{ report.rangeLabel }}</div>

    <div class="p-card">
      <h3>学习概览</h3>
      <div class="stat-cards">
        <div class="stat-card"><div class="stat-num">{{ report.studyDays }}</div><div class="stat-label">学习天数</div></div>
        <div class="stat-card"><div class="stat-num">{{ report.totalMin }}′</div><div class="stat-label">总时长（分钟）</div></div>
        <div class="stat-card"><div class="stat-num">{{ report.lessonsDone }}</div><div class="stat-label">完成课程</div></div>
        <div class="stat-card"><div class="stat-num">{{ report.starsTotal }}</div><div class="stat-label">获得星星</div></div>
        <div class="stat-card"><div class="stat-num">{{ report.trainsDone }}</div><div class="stat-label">专注训练次数</div></div>
        <div class="stat-card"><div class="stat-num">{{ report.focusAvgSec != null ? report.focusAvgSec + 's' : '—' }}</div><div class="stat-label">舒尔特平均用时</div></div>
      </div>
    </div>

    <div class="p-card">
      <h3>知识掌握</h3>
      <div class="bars">
        <div v-for="u in report.unitMastery" :key="u.unit" class="bar-row">
          <span class="b-label">U{{ u.unit }} {{ u.title }}</span>
          <div class="bar-track"><div class="bar-fill" :style="{ width: (u.open ? u.pct : 0) + '%' }"></div></div>
          <b style="width: 52px; text-align: right; font-size: 12px;">{{ u.open ? u.pct + '%' : '未开放' }}</b>
        </div>
      </div>
      <div v-if="report.weakKps.length" class="hint-text" style="margin-top: 10px;">
        可再巩固的知识点：{{ report.weakKps.join('、') }}
      </div>
      <!-- v1.3.0 P3：知识点掌握地图（三态 + 趋势；规则化聚合，离线旧数据无此字段时不渲染） -->
      <div v-if="report.mastery && report.mastery.length" style="margin-top: 14px;">
        <div style="font-size: 13px; font-weight: 800; margin-bottom: 8px;">掌握地图</div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
          <div v-for="m in report.mastery" :key="m.dim" :style="{ background: masteryBg(m), borderRadius: '12px', padding: '8px 10px' }">
            <div style="font-size: 13px; font-weight: 800;">
              {{ m.label }}
              <span style="font-weight: 600; font-size: 11px; opacity: 0.75;">{{ masteryText(m) }}</span>
            </div>
            <div style="font-size: 11px; color: #556; margin-top: 2px;">
              能力 {{ Math.round(m.ability * 100) }}% ·
              {{ m.trend > 0.02 ? '↑ 上升' : m.trend < -0.02 ? '↓ 回落' : '→ 平稳' }}
            </div>
          </div>
        </div>
        <div class="hint-text" style="margin-top: 8px;">
          掌握地图为 App 内练习表现的客观记录（规则化聚合），不构成任何能力评估结论。
        </div>
      </div>
    </div>

    <div class="p-card">
      <h3>专注力曲线（近 7 天 · 舒尔特最佳用时）</h3>
      <div class="trend-bars" style="height: 88px;">
        <div v-for="t in report.trend" :key="t.date" class="tb-col">
          <div
            class="tb-bar"
            :class="{ none: t.best == null }"
            :style="{ height: t.best == null ? '6px' : Math.max(12, Math.round(((t.best as number) / trendMax) * 100)) + '%' }"
            :title="t.best != null ? Math.round(t.best as number) + ' 秒' : '未训练'"
          ></div>
          <span class="tb-label">{{ t.date.slice(5) }}</span>
        </div>
      </div>
      <div class="hint-text" style="margin-top: 8px;">
        本周最佳 {{ report.bestThisWeek != null ? Math.round(report.bestThisWeek) + ' 秒' : '—' }}
        · 上一周期 {{ report.bestPrevWeek != null ? Math.round(report.bestPrevWeek) + ' 秒' : '—' }}
        <template v-if="report.lossAvg != null"> · 追踪平均跟丢 {{ report.lossAvg }} 次/局</template>
      </div>
      <!-- v1.3.0 P3：近 14 天训练时长曲线 + 错误/分心事件近远两期对比（仅自身对比） -->
      <div v-if="report.focusDaily && report.focusDaily.length" style="margin-top: 14px;">
        <div style="font-size: 13px; font-weight: 800; margin-bottom: 6px;">近 14 天训练时长（分钟）</div>
        <div class="trend-bars" style="height: 64px;">
          <div v-for="d in report.focusDaily" :key="d.date" class="tb-col">
            <div
              class="tb-bar"
              :class="{ none: !d.min }"
              :style="{ height: d.min ? Math.max(10, Math.round(((d.min as number) / focusMax) * 100)) + '%' : '4px' }"
              :title="d.date.slice(5) + '：' + (d.min || 0) + ' 分钟 / ' + d.trains + ' 次'"
            ></div>
            <span class="tb-label">{{ d.date.slice(8) }}</span>
          </div>
        </div>
        <div v-if="report.focusCompare" class="hint-text" style="margin-top: 6px;">
          错误次数：近 7 天 {{ report.focusCompare.recent.errors }} · 前 7 天 {{ report.focusCompare.prev.errors }}
          ｜分心事件：近 7 天 {{ report.focusCompare.recent.distractions }} · 前 7 天 {{ report.focusCompare.prev.distractions }}
          （仅与孩子自身前一期对比，不暗示任何能力结论）
        </div>
      </div>
      <div class="note-card">
        展示口径：仅与孩子自身历史对比，不含跨年龄常模、不含任何医学或能力评估结论（调研 §2.3 表述红线）。
      </div>
    </div>

    <!-- v1.3.0 P3：坚持度（正向框架；护栏达成说明强化「健康学习」卖点） -->
    <div v-if="report.streak" class="p-card">
      <h3>坚持度</h3>
      <div class="stat-cards">
        <div class="stat-card"><div class="stat-num">{{ report.streak.current }}</div><div class="stat-label">连续学习天数</div></div>
        <div class="stat-card"><div class="stat-num">{{ report.streak.best }}</div><div class="stat-label">最长连续（天）</div></div>
        <div class="stat-card"><div class="stat-num">{{ report.streak.daysGoalMet7 }}/7</div><div class="stat-label">近 7 天达成小目标（{{ report.streak.goalMin }} 分钟）</div></div>
      </div>
      <div class="note-card" style="margin-top: 10px;">
        所有学习都发生在家长设定的时间护栏内（单次 20 分钟 / 每日上限 40 分钟 / 护眼提醒）。每日小目标是正向建议，家长可在管控页调整。
      </div>
    </div>

    <div class="p-card">
      <h3>家长留言</h3>
      <div class="msg-card">{{ report.message }}</div>
      <div class="hint-text" style="margin-top: 8px;">留言由模板引擎基于客观数据生成，经法务审校文案库，不做功效承诺。</div>
    </div>

    <div class="p-card">
      <h3>下周建议</h3>
      <ul class="sugg-list">
        <li v-for="(s, i) in report.suggestions" :key="i">{{ s }}</li>
      </ul>
    </div>
  </div>
</template>
