<script setup lang="ts">
// 排序题（ordering，U3 比较与测量）：按「从短到长 / 从长到短」依次点选。
// 数据约定：items 数组本身已按 by 指定的正确顺序排列；展示时打乱。
// 点错不重置进度（儿童友好）：只抖动 + 计失误，点对的才进入序列。
import { reactive, ref } from 'vue'
import { sfx } from '../voice'
import { reportAnswer, reportWrong } from '../grading'

const props = defineProps<{ q: any; hintActive?: boolean; phase?: string; qIndex?: number }>()
const emit = defineEmits(['solve', 'wrong'])

const st = reactive({ picked: -1, solved: false })
const order = ref<number[]>([])

function shuffledIdx(): number[] {
  const a = props.q.items.map((_: any, i: number) => i)
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = a[i]; a[i] = a[j]; a[j] = t
  }
  return a
}
const display = ref(shuffledIdx())

// 下一个应点的物品下标（数据序）
function expectIdx(): number {
  const k = order.value.length
  return props.q.by === 'asc' ? k : props.q.items.length - 1 - k
}
function isPicked(dataIdx: number): boolean {
  return order.value.includes(dataIdx)
}
function pickedItems(): any[] {
  return order.value.map((i) => props.q.items[i])
}

const scored = () => (props.phase === 'practice' || props.phase === 'test') && typeof props.qIndex === 'number'

function tap(dataIdx: number) {
  if (st.solved || isPicked(dataIdx)) return
  sfx('click')
  if (dataIdx === expectIdx()) {
    order.value.push(dataIdx)
    if (order.value.length >= props.q.items.length) {
      st.solved = true
      // 上报点选序列（数据序下标），服务端按 by 方向独立复核
      if (scored()) reportAnswer(props.phase!, props.qIndex!, { order: [...order.value] })
      emit('solve')
    }
  } else {
    st.picked = dataIdx
    if (scored()) reportWrong(props.phase!, props.qIndex!)
    emit('wrong')
    window.setTimeout(() => { if (st.picked === dataIdx) st.picked = -1 }, 500)
  }
}

const palette = ['var(--fox)', 'var(--star)', 'var(--sky)', 'var(--teal, #59c3b8)', 'var(--fox)']
</script>

<template>
  <div>
    <div class="od-row">
      <template v-if="order.length">
        <div v-for="(it, k) in pickedItems()" :key="'p' + k" class="od-chip">
          <span class="od-seq">{{ k + 1 }}</span>
          <span v-if="it.emoji" class="od-emoji">{{ it.emoji }}</span>
          <span v-else-if="it.text">{{ it.text }}</span>
          <span v-if="it.bar" class="od-bar" :style="{ width: it.bar + '%', background: palette[k % palette.length] }"></span>
        </div>
      </template>
      <div v-else class="center-note">按提示顺序，一个一个点下面卡片里的物品</div>
    </div>
    <div class="q-scene" style="margin-top: 12px;">
      <button
        v-for="di in display"
        :key="di"
        class="od-card"
        :class="{ picked: isPicked(di), wrong: st.picked === di && !st.solved, hint: hintActive && !st.solved && di === expectIdx() }"
        @click="tap(di)"
      >
        <span v-if="q.items[di].emoji" class="od-emoji big">{{ q.items[di].emoji }}</span>
        <span v-else-if="q.items[di].text" class="od-text">{{ q.items[di].text }}</span>
        <span v-if="q.items[di].bar" class="od-bar" :style="{ width: Math.min(100, q.items[di].bar) + '%' }"></span>
      </button>
    </div>
  </div>
</template>
