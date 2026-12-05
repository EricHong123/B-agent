<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { store, toast } from '../../store'
import { getDailyPlan } from '../../api'
import { lessonNodes, isMember } from '../../logic'
import { UNITS, LESSONS } from '../../data/lessons'
import { CONFIG } from '../../data/config'
import { speak } from '../../voice'
import { track, EV } from '../../track'
import KidNav from '../../components/KidNav.vue'
import UnlockGate from '../../components/UnlockGate.vue'
import Companion from '../../components/Companion.vue'
import BreathAnchor from '../../components/BreathAnchor.vue'
import { STICKERS, earnedStickerIds } from '../../sticker'
import { backendOnline, apiCall } from '../../backendClient'

const router = useRouter()
const plan = computed(() => getDailyPlan())
// v2.1 P1-01 推荐位：画像驱动（服务端 /advice：弱型复习 + 主线下一课 + 全清庆祝；离线不显示）
const advice = ref<any[]>([])
async function loadAdvice() {
  if (!backendOnline()) return
  try {
    const r: any = await apiCall('/advice')
    advice.value = Array.isArray(r?.data?.advice) ? r.data.advice : []
  } catch { advice.value = [] }
}
function adviceLesson(id?: string) {
  const l = LESSONS.find((x) => x.id === id)
  return l ? l.title : ''
}
function adviceStop(id?: string) {
  return LESSONS.find((x) => x.id === id)?.stop || ''
}
// v2.1 P4-02 贴纸册：完课即点亮（纯推导，零上传）
const earnedIds = computed(() => earnedStickerIds(store.lessonRecords as Record<string, { stars: number }>))
function cheerSticker(s: (typeof STICKERS)[number]) {
  if (earnedIds.value.includes(s.id)) speak(`恭喜收集「${s.name}」贴纸！${s.praise}`)
  else speak('这枚贴纸还藏着哦，完成对应的课程就能点亮它！')
}
const nodes = computed(() => lessonNodes())
const member = computed(() => isMember())
const planLesson = computed(() => LESSONS.find((l) => l.id === plan.value.lessonId))
const gameName: Record<string, string> = { schulte: '舒尔特方格', spotdiff: '找不同', tracking: '视觉追踪' }

const gate = ref<{ show: boolean; reason: 'member' | 'daily' }>({ show: false, reason: 'member' })
function openGate(reason: 'member' | 'daily') {
  gate.value = { show: true, reason }
  track(EV.paywallView, { reason, surface: 'map' })
}

// 单元门禁：U1 免费开放；U2/U3 会员专属（PRD §6.3）
function unitOpen(u: number): boolean {
  return u === 1 || member.value
}
// 免费额度：每日 1 课（PRD §6.3）
function lessonQuotaLeft(): boolean {
  return member.value || store.daily.lessonsDone < CONFIG.freeTier.lessonsPerDay
}

// v2.2 P5-01 课前呼吸锚：门禁全部通过后再展示（不打扰被拦截用户），可跳过
const breathFor = ref('')
function goLesson(id: string) {
  breathFor.value = ''
  router.push(`/kid/lesson/${id}`)
}
function onBreathSkip(id: string) {
  track(EV.breathAnchorSkip, { lessonId: id })
  goLesson(id)
}
function openLesson(id: string) {
  const l = LESSONS.find((x) => x.id === id)
  if (l && !unitOpen(l.unit)) { openGate('member'); return }
  const n = nodes.value.find((x) => x.id === id)
  if (n && n.locked) {
    toast('先完成前面的课才能解锁哦～')
    return
  }
  if (!lessonQuotaLeft()) {
    track(EV.trainCapHit, { kind: 'lesson_quota' })
    openGate('daily')
    return
  }
  track(EV.breathAnchorShow, { lessonId: id })
  breathFor.value = id
}

function startToday() {
  if (!plan.value.warmupDone) {
    // 热身也占免费训练额度
    if (!member.value && store.daily.trainsDone >= CONFIG.freeTier.trainsPerDay) { openGate('daily'); return }
    router.push('/kid/focus?auto=warmup')
  } else openLesson(plan.value.lessonId)
}

onMounted(() => {
  speak(`欢迎回来！${store.child ? store.child.nickname + '，' : ''}今天先热身专注力，再开始新课程吧`)
  loadAdvice()
})
</script>

<template>
  <div class="page">

    <div class="plan-card card">
      <div class="plan-title">📅 今日计划</div>
      <div class="plan-rows">
        <div class="plan-row">
          <span>{{ plan.warmupDone ? '✅' : '🎯' }} 专注热身 · {{ gameName[plan.game] }}</span>
          <span class="plan-tag">专注加成 ×1.2</span>
        </div>
        <div class="plan-row">
          <span>📚 今日课程 · {{ planLesson ? planLesson.title : '' }}</span>
          <span class="plan-tag">约 5 分钟</span>
        </div>
      </div>
      <button class="btn btn-primary btn-big" @click="startToday">
        {{ plan.warmupDone ? '🚀 开始学习' : '🎯 先去热身' }}
      </button>
      <div v-if="!member" class="free-note">
        免费体验：每天 1 课 + 1 次训练 · <button class="link-btn" @click="openGate('member')">👑 开通会员不限量</button>
      </div>
    </div>

    <!-- v2.1 P1-01 推荐位：画像驱动「为你复习 / 下一课 / 全清庆祝」（离线不显示） -->
    <div v-if="advice.length" class="card advice-card">
      <template v-if="advice[0].kind === 'review'">
        <div class="adv-title">💡 练习建议</div>
        <div class="adv-text">再练练「{{ adviceLesson(advice[0].lessonId) }}」，上次这类题错得多，练完会更稳！</div>
        <button class="btn btn-primary" @click="openLesson(advice[0].lessonId)">去练一练</button>
      </template>
      <template v-else-if="advice[0].kind === 'continue'">
        <div class="adv-title">💡 下一课</div>
        <div class="adv-text">{{ adviceStop(advice[0].lessonId) ? adviceStop(advice[0].lessonId) + ' · ' : '' }}「{{ adviceLesson(advice[0].lessonId) }}」在等你！</div>
        <button class="btn btn-primary" @click="openLesson(advice[0].lessonId)">出发</button>
      </template>
      <template v-else>
        <div class="adv-title">🎉 全部通关！</div>
        <div class="adv-text">每节课都完成了，坚持每天热身专注力，乐乐为你骄傲！</div>
      </template>
    </div>

    <!-- v2.1 P4-01 学习伙伴：成长只来自学习行为，无购买入口 -->
    <Companion />

    <div v-for="u in UNITS" :key="u.unit" class="unit">
      <div class="unit-head">
        <span class="unit-title">U{{ u.unit }} {{ u.title }}</span>
        <span v-if="!unitOpen(u.unit)" class="unit-lock">👑 {{ u.note }}</span>
        <span v-else-if="u.unit > 1" class="member-tag">👑 会员内容</span>
      </div>

      <!-- 会员未开通：单元级解锁入口（儿童端不出现价格，转化在家长端完成） -->
      <div v-if="!unitOpen(u.unit)" class="unit-locked card">
        <p class="hint-text" style="margin: 2px 0 10px;">
          {{ u.unit === 2 ? '认识图形、拼搭、方位、规律与对称——会员内容包 U2。' : '分类、推理、找规律、比较测量——会员内容包 U3。' }}
        </p>
        <button class="btn btn-primary" @click="openGate('member')">👑 请爸爸妈妈开通</button>
      </div>

      <!-- v2.1 P4-02 U1 故事线：小狐狸点心店六站进度（已解锁单元内，与课程轨道并列） -->
      <div v-if="unitOpen(u.unit) && u.journey" class="card journey-card">
        <div class="j-head">
          <span>🦊 {{ u.journey.title }}</span>
          <span class="j-count">{{ nodes.filter((x) => x.unit === u.unit && x.stars > 0).length }}/{{ nodes.filter((x) => x.unit === u.unit).length }} 站</span>
        </div>
        <div class="j-logline">{{ u.journey.logline }}</div>
        <div class="j-dots">
          <span
            v-for="n in nodes.filter((x) => x.unit === u.unit)"
            :key="n.id"
            class="j-dot"
            :class="{ on: n.stars > 0 }"
            :title="n.title"
          >{{ n.stars > 0 ? '⭐' : '·' }}</span>
        </div>
      </div>

      <div v-if="unitOpen(u.unit)" class="lesson-track">
        <button
          v-for="n in nodes.filter((x) => x.unit === u.unit)"
          :key="n.id"
          class="lesson-node"
          :class="{ locked: n.locked, done: n.stars > 0 }"
          @click="openLesson(n.id)"
        >
          <span class="ln-num">{{ n.locked ? '🔒' : n.idx }}</span>
          <span class="ln-title">{{ n.title }}</span>
          <span class="ln-stars">{{ '★'.repeat(n.stars) }}{{ '☆'.repeat(Math.max(0, 3 - n.stars)) }}</span>
        </button>
      </div>
    </div>

    <!-- v2.1 P4-02 贴纸册：U1 六课各一枚，完课点亮（纯推导、零上传） -->
    <div class="card sticker-card">
      <div class="st-head">
        <span>📒 乐乐的贴纸册</span>
        <span class="st-count">{{ earnedIds.length }}/{{ STICKERS.length }}</span>
      </div>
      <div class="st-grid">
        <button
          v-for="s in STICKERS"
          :key="s.id"
          class="st-cell"
          :class="{ got: earnedIds.includes(s.id) }"
          @click="cheerSticker(s)"
        >
          <span class="st-emoji">{{ earnedIds.includes(s.id) ? s.emoji : '❓' }}</span>
          <span class="st-name">{{ earnedIds.includes(s.id) ? s.name : '？？' }}</span>
        </button>
      </div>
      <div class="st-hint">完成 U1 课程点亮贴纸 · 点一点听乐乐夸夸你</div>
    </div>

    <!-- v2.2 P5-01 课前呼吸锚（30 秒，可跳过；跳过率埋点为运营指标） -->
    <BreathAnchor v-if="breathFor" @done="goLesson(breathFor)" @skip="onBreathSkip(breathFor)" />

    <UnlockGate :show="gate.show" :reason="gate.reason" @close="gate.show = false" />
    <KidNav active="map" />
  </div>
</template>

<style scoped>
/* v2.1 P1-01 推荐位 */
.advice-card { padding: 12px 16px; margin-bottom: 12px; border: 2px dashed #ffe1a8; background: #fffdf6; }
.adv-title { font-size: 13px; font-weight: 900; color: #9a6b1f; }
.adv-text { font-size: 12px; color: #667; margin: 4px 0 8px; line-height: 1.5; }
/* v2.1 P4-02 U1 故事线卡 */
.journey-card { padding: 12px 16px; margin-bottom: 12px; }
.j-head { display: flex; justify-content: space-between; align-items: center; font-size: 14px; font-weight: 900; }
.j-count { font-size: 12px; color: #e08a00; font-weight: 900; }
.j-logline { font-size: 12px; color: #667; margin-top: 4px; line-height: 1.5; }
.j-dots { display: flex; gap: 10px; margin-top: 8px; }
.j-dot {
  width: 26px; height: 26px; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center;
  background: #f1f3f8; color: #bbc; font-size: 12px; font-weight: 900;
}
.j-dot.on { background: #fff3d6; color: #e08a00; }
/* v2.1 P4-02 贴纸册 */
.sticker-card { padding: 12px 16px; margin-bottom: 12px; }
.st-head { display: flex; justify-content: space-between; align-items: center; font-size: 14px; font-weight: 900; }
.st-count { font-size: 12px; color: #2aa876; font-weight: 900; }
.st-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 10px; }
.st-cell {
  display: flex; flex-direction: column; align-items: center; gap: 4px;
  padding: 10px 4px; border: 2px dashed #dfe3ee; border-radius: 14px;
  background: #fafbff; cursor: pointer;
}
.st-cell.got { border-style: solid; border-color: #ffd98a; background: #fffaf0; }
.st-emoji { font-size: 26px; line-height: 1; }
.st-name { font-size: 11px; font-weight: 700; color: #889; }
.st-cell.got .st-name { color: #9a6b1f; }
.st-hint { font-size: 11px; color: #889; margin-top: 8px; text-align: center; }
</style>
