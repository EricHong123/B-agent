<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { LESSONS } from '../../data/lessons'
import { store, nowIso, toast } from '../../store'
import { submitLessonResult } from '../../api'
import { backendOnline, apiCall } from '../../backendClient'
import { isMember } from '../../logic'
import { CONFIG } from '../../data/config'
import { speak, sfx } from '../../voice'
import { track, EV } from '../../track'
import { beginLessonRun, endLessonRun, flushChecks } from '../../grading'
import QuestionCard from '../../components/QuestionCard.vue'

const route = useRoute()
const router = useRouter()
const lesson = computed(() => LESSONS.find((l) => l.id === route.params.id) || LESSONS[0])

type Stage = 'story' | 'introQ' | 'teach' | 'practice' | 'test' | 'submitting'
const stage = ref<Stage>('story')
const storyLine = ref(0)
const teachStep = ref(0)
const qIndex = ref(0)
const startedTs = ref(Date.now())
const startedAt = ref(nowIso())
// 本课 run 上下文：逐题作答上报与结算共用同一 clientRunId（服务端 run-log 复核的关联键）
let clientRunId = ''
// v1.2.0 自适应：服务端动态练习排序（弱题型前置）；离线/失败静默回退本地原序（判分仍按原始下标上报）
const practiceSeq = ref<number[] | null>(null)
const stats = ref({ practiceFirstTry: 0, practiceTotal: 0, testCorrect: 0, testTotal: 0, hints: 0 })
const showExit = ref(false)
// 课中退出守卫（单课原子性，进度回滚）：顶栏返回键 / 浏览器返回统一弹确认；
// 程序化跳转（门禁兜底 replace / 完成结算 replace）先置 leaveAllowed 放行。
const leaveAllowed = ref(false)
onBeforeRouteLeave(() => {
  if (leaveAllowed.value) return true
  showExit.value = true
  return false
})

const stageKeys: Stage[] = ['story', 'introQ', 'teach', 'practice', 'test', 'submitting']
const dotIndex = computed(() => {
  const s = stage.value === 'introQ' ? 'story' : stage.value
  const idx = stageKeys.indexOf(s as Stage)
  if (idx <= 1) return 0
  if (idx === 2) return 1
  if (idx === 3) return 2
  return 3
})

const practiceDisp = computed(() => {
  const l = lesson.value
  const seq = practiceSeq.value
  if (!seq || seq.length !== l.practice.length) return l.practice
  const arr = seq.map((i) => l.practice[i]).filter(Boolean)
  return arr.length === l.practice.length ? arr : l.practice
})
// 上报用原始下标（run-log 键空间与 recomputeFromRunLog 一致）；展示用排序后序列
const reportIdx = computed(() =>
  stage.value === 'practice' && practiceSeq.value && practiceSeq.value.length === lesson.value.practice.length
    ? practiceSeq.value[qIndex.value] ?? qIndex.value
    : qIndex.value
)

const currentQ = computed(() => {
  const l = lesson.value
  if (stage.value === 'introQ') return l.introQ
  if (stage.value === 'practice') return practiceDisp.value[qIndex.value]
  if (stage.value === 'test') return l.test[qIndex.value]
  return null
})

onMounted(() => {
  // 商业化门禁兜底（Map 已拦，这里防直连 URL / 刷新绕过）：
  // ① U2/U3 会员专属；② 免费用户每日 1 课额度（PRD §6.3）
  const l = lesson.value
  if (l.unit > 1 && !isMember()) {
    toast('这是会员专属内容～请爸爸妈妈开通哦')
    leaveAllowed.value = true
    router.replace('/kid/map')
    return
  }
  if (!isMember() && store.daily.lessonsDone >= CONFIG.freeTier.lessonsPerDay) {
    toast('今天的免费课程用完啦～开通会员随便学')
    leaveAllowed.value = true
    router.replace('/kid/map')
    return
  }
  // 正式构建：课程结算依赖服务端逐题复核（run-log），离线不开课（训练类游戏不受影响）
  if (!import.meta.env.DEV && !backendOnline()) {
    toast('这节课需要联网，请检查网络后再试')
    leaveAllowed.value = true
    router.replace('/kid/map')
    return
  }
  clientRunId = beginLessonRun(l.id)
  // 自适应题序：在线时拉取服务端 practiceOrder（失败/离线静默回退，不阻塞开课）
  if (backendOnline()) {
    apiCall(`/content/lessons/${l.id}`).then((r) => {
      const ord = r.data?.practiceOrder
      if (r.ok && Array.isArray(ord) && ord.length === l.practice.length) practiceSeq.value = ord
    }).catch(() => { /* 离线降级：本地原序 */ })
  }
  speak(`我们一起来学：${lesson.value.title}`)
  track(EV.lessonStart, { lessonId: l.id, unit: l.unit })
})

function storyNext() {
  if (storyLine.value < lesson.value.story.lines.length - 1) {
    storyLine.value += 1
    sfx('click')
    speak(lesson.value.story.lines[storyLine.value])
  } else {
    stage.value = 'introQ'
  }
}
function introDone() {
  stage.value = 'teach'
  teachStep.value = 0
  speak('一起看一看是怎么变的')
}
function teachNext() {
  if (teachStep.value < lesson.value.teach.length - 1) {
    teachStep.value += 1
    sfx('click')
    speak(lesson.value.teach[teachStep.value].text)
  } else {
    stage.value = 'practice'
    qIndex.value = 0
    speak('练习时间！')
  }
}
function practiceDone(r: any) {
  stats.value.practiceTotal += 1
  if (r.firstTryCorrect) stats.value.practiceFirstTry += 1
  if (r.usedHint) stats.value.hints += 1
  if (qIndex.value < lesson.value.practice.length - 1) {
    qIndex.value += 1
    return
  }
  stage.value = 'test'
  qIndex.value = 0
  speak('小测试时间，展示一下学到的本领！')
}
function testDone(r: any) {
  stats.value.testTotal += 1
  if (r.firstTryCorrect) stats.value.testCorrect += 1
  if (r.usedHint) stats.value.hints += 1
  if (qIndex.value < lesson.value.test.length - 1) {
    qIndex.value += 1
    return
  }
  finish()
}

async function finish() {
  stage.value = 'submitting'
  // 冲刷在途的逐题上报（结算复核依赖服务端 run-log 完整落账）
  await flushChecks()
  const durationSec = Math.round((Date.now() - startedTs.value) / 1000)
  const payload = {
    clientRunId,
    lessonId: lesson.value.id,
    configVersion: 1,
    startedAt: startedAt.value,
    finishedAt: nowIso(),
    durationSec,
    practiceFirstTryCorrect: stats.value.practiceFirstTry,
    practiceTotal: stats.value.practiceTotal,
    testCorrect: stats.value.testCorrect,
    testTotal: stats.value.testTotal,
    hints: stats.value.hints,
    warmupDoneAtSubmit: store.daily.warmupDone
  }
  track(EV.lessonComplete, {
    lessonId: lesson.value.id,
    durationSec,
    testCorrect: stats.value.testCorrect,
    testTotal: stats.value.testTotal,
    hints: stats.value.hints
  })
  let res: any = await submitLessonResult(payload)
  // run-log 不完整（个别上报因网络抖动丢失）→ 短暂等待后重交一次
  if (res && res.accepted === false && res.reason === 'run_log_incomplete') {
    await new Promise((r) => setTimeout(r, 1200))
    await flushChecks()
    res = await submitLessonResult(payload)
  }
  endLessonRun()
  if (res && res.queued) {
    store.lastSettle = { queued: true, lessonId: payload.lessonId }
    toast('网络不可用，成绩将在联网后自动同步')
  } else if (res && res.accepted === false) {
    store.lastSettle = { queued: false, lessonId: payload.lessonId, rejected: true, reason: res.reason }
    toast('成绩未记录，稍后可以再试一次')
  } else {
    store.lastSettle = {
      queued: false,
      lessonId: payload.lessonId,
      stars: res.stars,
      coins: res.coins,
      warmupBonus: !!res.warmupBonus,
      newBadges: res.newBadges || [],
      synced: true
    }
  }
  leaveAllowed.value = true
  router.replace('/kid/settle')
}

function listen() {
  const l = lesson.value
  if (stage.value === 'story') speak(l.story.lines[storyLine.value])
  else if (stage.value === 'teach') speak(l.teach[teachStep.value].text)
  else if (currentQ.value) speak(currentQ.value.prompt)
}
</script>

<template>
  <div class="page">

    <div class="stage-dots">
      <span v-for="i in 4" :key="i" class="dot" :class="{ on: dotIndex >= i - 1 }"></span>
    </div>
    <div class="center-note" style="margin-top: -8px;">
      {{ stage === 'story' || stage === 'introQ' ? '认一认' : stage === 'teach' ? '学一学' : stage === 'practice' ? '练一练' : stage === 'test' ? '测一测' : '结算中' }}
    </div>

    <!-- 认：故事引入 -->
    <div v-if="stage === 'story'" class="card story-card">
      <div class="story-scene">{{ lesson.story.scene.join(' ') }}</div>
      <div class="story-line">{{ lesson.story.lines[storyLine] }}</div>
      <button class="btn btn-primary btn-big" @click="storyNext">
        {{ storyLine < lesson.story.lines.length - 1 ? '继续 ▶' : '开始小互动 ▶' }}
      </button>
    </div>

    <!-- 认：互动题（不计分） -->
    <QuestionCard v-else-if="stage === 'introQ' && currentQ" :q="currentQ" mode="intro" @done="introDone" />

    <!-- 学：演示步骤 -->
    <div v-else-if="stage === 'teach'" class="card teach-card">
      <div class="teach-emoji" :class="'anim-' + (lesson.teach[teachStep].anim || 'pop')" :key="teachStep">
        {{ lesson.teach[teachStep].emoji }}
      </div>
      <div class="teach-text">{{ lesson.teach[teachStep].text }}</div>
      <button class="btn btn-primary btn-big" @click="teachNext">
        {{ teachStep < lesson.teach.length - 1 ? '下一步 ▶' : '开始练习 ▶' }}
      </button>
    </div>

    <!-- 练 / 测 -->
    <QuestionCard
      v-else-if="(stage === 'practice' || stage === 'test') && currentQ"
      :key="stage + qIndex"
      :q="currentQ"
      :mode="stage === 'practice' ? 'practice' : 'test'"
      :phase="stage === 'practice' ? 'practice' : 'test'"
      :q-index="reportIdx"
      @done="stage === 'practice' ? practiceDone($event) : testDone($event)"
    />

    <!-- 提交中 -->
    <div v-else-if="stage === 'submitting'" class="card" style="text-align: center;">
      <div class="spinner"></div>
      <p class="hint-text">正在记录你的成绩…</p>
    </div>

    <button class="listen-btn" title="再听一遍" @click="listen">🔊</button>

    <!-- 退出确认（单课原子性：进度回滚） -->
    <div v-if="showExit" class="modal-mask" @click.self="showExit = false">
      <div class="modal-card" style="text-align: center;">
        <h3>要离开这一课吗？</h3>
        <p class="hint-text">现在离开的话，这一课的进度会回到起点哦。</p>
        <div style="display: flex; gap: 10px; margin-top: 14px;">
          <button class="btn btn-ghost" style="flex: 1;" @click="showExit = false">继续学习</button>
          <button class="btn btn-danger" style="flex: 1;" @click="leaveAllowed = true; router.back()">离开</button>
        </div>
      </div>
    </div>
  </div>
</template>
