<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { store } from '../../store'
import { LESSONS } from '../../data/lessons'
import { nextLessonId } from '../../logic'
import { speak, sfx } from '../../voice'
import { track, EV } from '../../track'
import { computeCompanion, activeDaysOf, lessonXp } from '../../companion'

const router = useRouter()
const s = computed(() => (store.lastSettle || {}) as any)
const lessonTitle = computed(() => LESSONS.find((l) => l.id === s.value.lessonId)?.title || '课程')
const nextId = computed(() => nextLessonId())
// v2.1 P2-02 低屏幕延伸卡：完课生成 10 分钟线下亲子任务（本地内容，离线可用；打卡在家长端）
const offlineCard = computed(() => LESSONS.find((l) => l.id === s.value.lessonId)?.offlineCard || null)
// v2.2 P5-02 心情命名卡：每日首次完课展示一次；心情值仅存本设备 localStorage（零上报/不进画像/不跨档案）
const MOODS = [
  { id: 'happy', emoji: '😄', label: '开心' },
  { id: 'calm', emoji: '😌', label: '平静' },
  { id: 'tired', emoji: '😪', label: '有点累' },
  { id: 'grumpy', emoji: '😕', label: '不太爽' }
] as const
const MOOD_DAY_KEY = 'lezhi_mood_day_v1'
const MOOD_LOG_KEY = 'lezhi_mood_v1'
const moodShown = ref(false)
function logMood(id: string) {
  const today = new Date().toISOString().slice(0, 10)
  try {
    localStorage.setItem(MOOD_DAY_KEY, today)
    if (id) {
      const log = JSON.parse(localStorage.getItem(MOOD_LOG_KEY) || '{}')
      log[today] = id
      localStorage.setItem(MOOD_LOG_KEY, JSON.stringify(log))
      speak('记下啦！明天再来聊聊心情吧')
    }
  } catch { /* 存储不可用：静默 */ }
  moodShown.value = false
}
// v2.1 P4-01 学习伙伴：完课成长反馈 + 进化庆祝（stage 本地记忆，进化事件埋点无 PII）
const COMP_STAGE_KEY = 'lezhi_companion_stage_v1'
const comp = computed(() => computeCompanion((store.lessonRecords || {}) as any, activeDaysOf(store as any)))
const compRecord = computed(() => (store.lessonRecords || {})[s.value.lessonId as string])
const lessonGain = computed(() => (compRecord.value ? lessonXp(compRecord.value) : 0))
const stageUp = ref(false)

onMounted(() => {
  if (!store.lastSettle) {
    router.replace('/kid/map')
    return
  }
  if (offlineCard.value && !s.value.rejected) track(EV.offlineCardView, { lessonId: s.value.lessonId })
  // v2.2 P5-02 心情卡：每日首次完课展示一次（仅曝光埋点；心情值零上报）
  if (!s.value.rejected) {
    let lastMoodDay = ''
    try { lastMoodDay = localStorage.getItem(MOOD_DAY_KEY) || '' } catch { /* noop */ }
    if (lastMoodDay !== new Date().toISOString().slice(0, 10)) {
      moodShown.value = true
      track(EV.moodCardView, { lessonId: s.value.lessonId })
    }
  }
  // 伙伴进化检测：本地记忆的旧形态 < 当前形态 → 庆祝 + 埋点（首次进入静默存档不庆祝）
  if (!s.value.rejected) {
    let prev = -1
    try { prev = Number(localStorage.getItem(COMP_STAGE_KEY) ?? -1) } catch { /* 存储不可用：跳过检测 */ }
    if (Number.isFinite(prev) && comp.value.stage > prev) {
      stageUp.value = prev >= 0
      track(EV.companionStageUp, { stage: comp.value.stage })
    }
    try { localStorage.setItem(COMP_STAGE_KEY, String(comp.value.stage)) } catch { /* noop */ }
  }
  track(EV.settleView, {
    lessonId: s.value.lessonId, stars: s.value.stars ?? 0, coins: s.value.coins ?? 0,
    warmupBonus: !!s.value.warmupBonus, queued: !!s.value.queued, rejected: !!s.value.rejected
  })
  sfx('star')
  window.setTimeout(() => sfx('coin'), 500)
  if (s.value.queued) speak('完成啦！联网后成绩会自动记录。')
  else if (s.value.rejected) speak('这次成绩没有记上，休息一下再试一次吧。')
  else speak(`太棒了！你拿到了 ${s.value.stars} 颗星和 ${s.value.coins} 个乐智币！`)
})

function goFocus() { router.replace('/kid/focus') }
function goMap() { router.replace('/kid/map') }
function goNext() { router.replace(`/kid/lesson/${nextId.value}`) }
</script>

<template>
  <div class="page">

    <div class="card settle-card">
      <template v-if="s.queued">
        <div style="font-size: 60px;">📡</div>
        <div class="settle-title">{{ lessonTitle }} 完成啦！</div>
        <div class="settle-sync">成绩已加入同步队列，联网后自动记录并发放奖励</div>
      </template>
      <template v-else-if="s.rejected">
        <div style="font-size: 60px;">🤗</div>
        <div class="settle-title">这次成绩没有记上</div>
        <div class="settle-sync">没关系，休息一下再试一次吧！</div>
      </template>
      <template v-else>
        <div class="settle-title">🎉 {{ lessonTitle }} 完成！</div>
        <div class="settle-stars">
          <span v-for="i in 3" :key="i" class="star" :class="{ on: i <= (s.stars || 0) }">{{ i <= (s.stars || 0) ? '⭐' : '☆' }}</span>
        </div>
        <div class="settle-coins">
          🪙 +{{ s.coins || 0 }}
          <span v-if="s.warmupBonus" class="bonus-tag">专注加成 ×1.2</span>
        </div>
        <div v-if="s.newBadges && s.newBadges.length" class="settle-badges">
          <div v-for="b in s.newBadges" :key="b.id" class="new-badge">{{ b.emoji }} 新徽章 · {{ b.name }}</div>
        </div>
      </template>

      <!-- v2.1 P4-01 学习伙伴反馈（被拒结算不展示） -->
      <div v-if="!s.rejected" class="companion-line">
        <span class="cl-face">{{ comp.emoji }}{{ comp.accessory }}</span>
        <span v-if="stageUp" class="cl-stageup">🎉 乐乐进化成「{{ comp.stageName }}」啦！</span>
        <span v-else-if="lessonGain > 0" class="cl-msg">乐乐的成长值 +{{ lessonGain }} · {{ comp.stageName }}（{{ comp.pct }}%）</span>
        <span v-else class="cl-msg">乐乐在陪你庆祝！</span>
      </div>

      <!-- v2.1 P2-02 线下小任务卡（被拒结算不展示） -->
      <div v-if="offlineCard && !s.rejected" class="offline-card">
        <div class="oc-title">{{ offlineCard.emoji }} 线下小任务 · {{ offlineCard.title }}</div>
        <div class="oc-sub">大约 {{ offlineCard.minutes }} 分钟，和爸爸妈妈一起做（不看屏幕哦）</div>
        <ol class="oc-steps">
          <li v-for="(st, i) in offlineCard.steps" :key="i">{{ st }}</li>
        </ol>
        <div class="oc-foot">完成后，请家长在「家长专区 → 健康学习」里打卡 ✅</div>
      </div>

      <!-- v2.2 P5-02 心情命名卡：每日首次完课偶发一次；心情值仅存本设备，零上报 -->
      <div v-if="moodShown && !s.rejected" class="mood-card">
        <div class="md-title">🌈 今天的心情是什么？</div>
        <div class="md-row">
          <button v-for="m in MOODS" :key="m.id" class="md-opt" @click="logMood(m.id)">{{ m.emoji }}<span>{{ m.label }}</span></button>
        </div>
        <button class="link-btn" @click="logMood('')">今天先不记录</button>
      </div>

      <div class="settle-btns">
        <button v-if="!s.queued && !s.rejected && nextId !== s.lessonId" class="btn btn-teal btn-big" @click="goNext">
          📚 学下一课
        </button>
        <button class="btn btn-ghost btn-big" @click="goFocus">🎯 去练专注</button>
        <button class="btn btn-primary btn-big" @click="goMap">🗺️ 回到地图</button>
      </div>
      <div class="settle-tomorrow">🌈 明天的小目标：解锁下一课，收集更多星星！</div>
    </div>
  </div>
</template>

<style scoped>
/* v2.1 P2-02 线下小任务卡（v4 浅底白卡体系内的薄荷色虚线面板） */
.offline-card {
  margin: 14px 0 4px;
  padding: 12px 14px;
  background: #f0faf7;
  border: 2px dashed #7fd8c3;
  border-radius: 16px;
  text-align: left;
}
.oc-title { font-size: 15px; font-weight: 900; color: #1f7a63; }
.oc-sub { font-size: 12px; color: #5a7a70; margin: 4px 0 8px; }
.oc-steps { margin: 0; padding-left: 20px; font-size: 13px; line-height: 1.9; color: #333; }
.oc-foot { margin-top: 8px; font-size: 12px; color: #1f7a63; font-weight: 700; }
/* v2.2 P5-02 心情命名卡 */
.mood-card {
  margin: 12px 0 2px; padding: 12px 14px;
  background: #f3f0ff; border-radius: 16px; text-align: center;
}
.md-title { font-size: 13px; font-weight: 900; color: #5b4b9e; }
.md-row { display: flex; justify-content: center; gap: 10px; margin: 10px 0 6px; }
.md-opt {
  display: flex; flex-direction: column; align-items: center; gap: 2px;
  padding: 8px 10px; border: 2px solid #ddd4f7; border-radius: 14px;
  background: #fff; font-size: 22px; cursor: pointer;
}
.md-opt span { font-size: 11px; font-weight: 700; color: #667; }
/* v2.1 P4-01 学习伙伴反馈行 */
.companion-line {
  display: flex; align-items: center; justify-content: center; gap: 8px;
  margin: 12px 0 2px; padding: 8px 12px;
  background: #fff8ec; border-radius: 14px;
}
.cl-face { font-size: 22px; line-height: 1; }
.cl-msg { font-size: 12px; font-weight: 700; color: #9a6b1f; }
.cl-stageup { font-size: 13px; font-weight: 900; color: #e08a00; }
</style>
