<script setup lang="ts">
// 规律填空题：U2「规律排序」与 U3「找规律（进阶）」共用（patternFill 题型）。
// seq 中 null 为空缺位；答对后空缺位自动填入正确选项，形成完整序列的视觉确认。
import { reactive, computed } from 'vue'
import { sfx } from '../voice'
import { reportAnswer, reportWrong } from '../grading'

const props = defineProps<{ q: any; hintActive?: boolean; phase?: string; qIndex?: number }>()
const emit = defineEmits(['solve', 'wrong'])

const st = reactive({ picked: -1, solved: false })

const correctLabel = computed(() => {
  const o = props.q.options[props.q.correct]
  return o ? (o.emoji || o.text || '') : ''
})

const scored = () => (props.phase === 'practice' || props.phase === 'test') && typeof props.qIndex === 'number'

function choose(i: number) {
  if (st.solved) return
  sfx('click')
  st.picked = i
  if (i === props.q.correct) {
    st.solved = true
    if (scored()) reportAnswer(props.phase!, props.qIndex!, { index: i })
    emit('solve')
  } else {
    if (scored()) reportWrong(props.phase!, props.qIndex!)
    emit('wrong')
    window.setTimeout(() => { if (st.picked === i) st.picked = -1 }, 500)
  }
}
</script>

<template>
  <div>
    <div class="pt-row">
      <template v-for="(tok, i) in q.seq" :key="i">
        <span v-if="tok !== null && tok !== undefined" class="pt-token">{{ tok }}</span>
        <span
          v-else
          class="pt-blank"
          :class="{ filled: st.solved, hint: hintActive && !st.solved }"
        >{{ st.solved ? correctLabel : '?' }}</span>
      </template>
    </div>
    <div class="q-options" style="margin-top: 14px;">
      <button
        v-for="(opt, i) in q.options"
        :key="i"
        class="q-opt"
        :class="{ picked: st.picked === i && !st.solved, right: st.solved && i === q.correct, wrong: st.picked === i && !st.solved }"
        @click="choose(i)"
      >
        <span v-if="opt.emoji" class="q-opt-emoji">{{ opt.emoji }}</span>
        <span v-else>{{ opt.text }}</span>
      </button>
    </div>
  </div>
</template>
