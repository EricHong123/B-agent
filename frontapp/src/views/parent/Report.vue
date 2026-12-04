<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { buildReport } from '../../logic'
import { track, EV } from '../../track'
import { backendOnline, apiCall } from '../../backendClient'

const weekOffset = ref(0)
const report = ref(buildReport(0))
const trendMax = computed(() => Math.max(30, ...report.value.trend.map((t) => t.best ?? 0)))

// 后端在线时用服务端聚合报告（P04 权威口径）；离线兜底本地模板计算
async function loadReport() {
  if (backendOnline()) {
    const r = await apiCall(`/report?weekOffset=${weekOffset.value}`)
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
watch(weekOffset, () => void loadReport())
</script>

<template>
  <div class="p-wrap">
    <div class="week-switch">
      <button class="btn week-btn" :class="{ 'btn-primary': weekOffset === 0 }" @click="weekOffset = 0">本周</button>
      <button class="btn week-btn" :class="{ 'btn-primary': weekOffset === 1 }" @click="weekOffset = 1">上周</button>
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
      <div class="note-card">
        展示口径：仅与孩子自身历史对比，不含跨年龄常模、不含任何医学或能力评估结论（调研 §2.3 表述红线）。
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
