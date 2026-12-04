<script setup lang="ts">
// 题目编排器：统一「提示 / 对错反馈 / 语音鼓励 / 失误计数」骨架。
// - 内置题型：choice（含线索推理 clues、SVG 形状选项）/ countPick / pickAll
// - 委派题型：gridTap / patternFill / snapBuild / classify / ordering（U2/U3 新增，见各子组件）
import { reactive, computed } from 'vue'
import { sfx, speak } from '../voice'
import { reportAnswer, reportWrong } from '../grading'
import ShapeIcon from './ShapeIcon.vue'
import QGridTap from './QGridTap.vue'
import QPatternFill from './QPatternFill.vue'
import QSnapBuild from './QSnapBuild.vue'
import QClassify from './QClassify.vue'
import QOrdering from './QOrdering.vue'

// phase/qIndex：计分题（practice/test）上报逐题作答用；intro 互动题不计分不上报
const props = defineProps<{ q: any; mode: 'practice' | 'test' | 'intro'; phase?: 'practice' | 'test'; qIndex?: number }>()
const emit = defineEmits(['done'])

const scored = computed(() => (props.phase === 'practice' || props.phase === 'test') && typeof props.qIndex === 'number')
function report(sel: unknown) {
  if (scored.value) reportAnswer(props.phase!, props.qIndex!, sel, st.hintUsed)
}
function reportMiss() {
  if (scored.value) reportWrong(props.phase!, props.qIndex!)
}

const st = reactive({
  picked: -1,
  tapped: [] as number[],
  wrongOnce: false,
  hintUsed: false,
  hintActive: false,
  solved: false,
  shake: false
})

const DELEGATED = ['gridTap', 'patternFill', 'snapBuild', 'classify', 'ordering']
const isDelegated = computed(() => DELEGATED.includes(props.q?.type))
const delegateName = computed(() => {
  switch (props.q?.type) {
    case 'gridTap': return QGridTap
    case 'patternFill': return QPatternFill
    case 'snapBuild': return QSnapBuild
    case 'classify': return QClassify
    case 'ordering': return QOrdering
    default: return null
  }
})

const PRAISE = ['太棒了！', '答对啦！', '真厉害！', '好极了！']

function solve() {
  if (st.solved) return
  st.solved = true
  sfx('ok')
  const p = PRAISE[Math.floor(Math.random() * PRAISE.length)]
  speak(p)
  const firstTryCorrect = !st.wrongOnce
  const usedHint = st.hintUsed
  setTimeout(() => emit('done', { firstTryCorrect, usedHint }), 950)
}

function wrong() {
  st.wrongOnce = true
  st.shake = true
  sfx('err')
  setTimeout(() => { st.shake = false }, 450)
  if (props.mode === 'practice') speak('再试一次，你可以的！')
}

function choose(i: number) {
  if (st.solved) return
  sfx('click')
  st.picked = i
  if (i === props.q.correct) { report({ index: i }); solve() }
  else { reportMiss(); wrong() }
}

function toggleTap(i: number) {
  if (st.solved) return
  sfx('click')
  const k = st.tapped.indexOf(i)
  if (k >= 0) st.tapped.splice(k, 1)
  else st.tapped.push(i)
}

function confirmPickAll() {
  if (st.solved) return
  const q = props.q
  const target: number[] = []
  q.scene.forEach((e: string, i: number) => { if (e === q.target) target.push(i) })
  const ok = target.length === st.tapped.length && target.every((i: number) => st.tapped.includes(i))
  if (ok) { report({ tapped: [...st.tapped] }); solve() }
  else { reportMiss(); wrong() }
}

function hint() {
  st.hintUsed = true
  st.hintActive = true
  speak('我们一起看一看，注意发光的地方')
}

const showHintBtn = computed(() => props.mode === 'practice' && st.wrongOnce && !st.hintUsed && !st.solved)
</script>

<template>
  <div class="qcard" :class="{ shake: st.shake, solved: st.solved }">
    <div class="q-prompt">{{ q.prompt }}</div>

    <!-- 推理线索（U3 简单推理） -->
    <div v-if="q.clues && q.clues.length" class="q-clues">
      <div v-for="(c, i) in q.clues" :key="i" class="q-clue">🔍 {{ c }}</div>
    </div>

    <!-- countPick 场景（静态展示） -->
    <div v-if="q.type === 'countPick'" class="q-scene static">
      <span v-for="(e, i) in q.scene" :key="i" class="q-item">{{ e }}</span>
    </div>

    <!-- choice / countPick / selPick 选项（支持 SVG 形状选项，U2 认识图形；selPick = v2.2 SEL 情境题） -->
    <div v-if="q.type === 'choice' || q.type === 'countPick' || q.type === 'selPick'" class="q-options">
      <button
        v-for="(opt, i) in q.options"
        :key="i"
        class="q-opt"
        :class="{
          picked: st.picked === i,
          right: st.solved && st.picked === i,
          wrong: st.picked === i && st.wrongOnce && !st.solved,
          hint: st.hintActive && i === q.correct
        }"
        @click="choose(i)"
      >
        <ShapeIcon v-if="opt.shape" :shape="opt.shape" :size="60" :color="opt.color" />
        <span v-else-if="opt.emoji" class="q-opt-emoji">{{ opt.emoji }}</span>
        <span v-else>{{ opt.text }}</span>
      </button>
    </div>

    <!-- pickAll 多点选 -->
    <template v-if="q.type === 'pickAll'">
      <div class="q-scene">
        <button
          v-for="(e, i) in q.scene"
          :key="i"
          class="q-item"
          :class="{ sel: st.tapped.includes(i), hint: st.hintActive && e === q.target }"
          @click="toggleTap(i)"
        >{{ e }}</button>
      </div>
      <button v-if="!st.solved" class="btn btn-primary q-confirm" @click="confirmPickAll()">
        点好了，确认（已选 {{ st.tapped.length }} 个）
      </button>
    </template>

    <!-- U2/U3 委派题型 -->
    <component
      :is="delegateName"
      v-else-if="delegateName"
      :q="q"
      :hint-active="st.hintActive"
      :phase="scored ? phase : ''"
      :q-index="qIndex"
      @solve="solve"
      @wrong="wrong"
    />

    <div class="q-foot">
      <button v-if="showHintBtn" class="btn btn-ghost" @click="hint()">🤝 一起想一想</button>
      <div v-if="st.solved" class="q-ok">✅</div>
    </div>
  </div>
</template>
