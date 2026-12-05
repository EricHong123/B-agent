<script setup lang="ts">
// 网格点选题：U2「方位」与「对称」共用（gridTap 题型）。
// mark=高亮参照格（对称题的 ★ / 方位题的主角），axis=对称轴参考线。
import { reactive } from 'vue'
import { sfx } from '../voice'
import { reportAnswer, reportWrong } from '../grading'

const props = defineProps<{ q: any; hintActive?: boolean; phase?: string; qIndex?: number }>()
const emit = defineEmits(['solve', 'wrong'])

const st = reactive({ picked: -1, solved: false })

// 计分题逐题上报（结算复核链路；phase 为空 = intro 不上报）
const scored = () => (props.phase === 'practice' || props.phase === 'test') && typeof props.qIndex === 'number'

function tap(i: number) {
  if (st.solved) return
  sfx('click')
  if (i === props.q.correct) {
    st.solved = true
    if (scored()) reportAnswer(props.phase!, props.qIndex!, { index: i })
    emit('solve')
  } else {
    st.picked = i
    if (scored()) reportWrong(props.phase!, props.qIndex!)
    emit('wrong')
    window.setTimeout(() => { if (st.picked === i) st.picked = -1 }, 500)
  }
}
</script>

<template>
  <div class="gt-wrap">
    <div class="gt-grid" :style="{ gridTemplateColumns: `repeat(${q.cols}, 1fr)` }">
      <button
        v-for="(c, i) in q.cells"
        :key="i"
        class="gt-cell"
        :class="{
          right: st.solved && i === q.correct,
          wrong: st.picked === i && !st.solved,
          marked: i === q.mark,
          hint: hintActive && i === q.correct && !st.solved
        }"
        @click="tap(i)"
      >{{ c }}</button>
    </div>
    <div v-if="q.axis" class="gt-axis" :class="q.axis"></div>
  </div>
</template>
