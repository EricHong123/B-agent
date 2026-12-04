<script setup lang="ts">
// 分类整理题（classify，U3）：把物品拖进正确的分类框。
// 即时反馈：放对 → 锁定进框；放错 → 弹回并计一次失误。框内物品可点一下取回重拖（降低挫败感）。
import { reactive, computed } from 'vue'
import { sfx } from '../voice'
import { reportAnswer, reportWrong } from '../grading'
import { attachDrag } from './dragDrop'

const props = defineProps<{ q: any; hintActive?: boolean; phase?: string; qIndex?: number }>()
const emit = defineEmits(['solve', 'wrong'])

// itemId → binId
const placed = reactive<Record<string, string>>({})

function binOf(itemId: string): string | undefined {
  return placed[itemId]
}
function itemsOfBin(binId: string): any[] {
  return props.q.items.filter((it: any) => placed[it.id] === binId)
}
function inTray(it: any): boolean {
  return !placed[it.id]
}
function allDone(): boolean {
  return props.q.items.every((it: any) => placed[it.id])
}
const hintBinId = computed(() => {
  if (!props.hintActive) return ''
  const first = props.q.items.find((it: any) => !placed[it.id])
  return first ? first.bin : ''
})

const scored = () => (props.phase === 'practice' || props.phase === 'test') && typeof props.qIndex === 'number'

function unplace(itemId: string) {
  delete placed[itemId]
  sfx('click')
}

function onGrab(e: PointerEvent, item: any) {
  const el = e.currentTarget as HTMLElement
  attachDrag(el, {
    onDrop: (target) => {
      if (!target) return
      const binId = target.getAttribute('data-drop') || ''
      if (binId === item.bin && !placed[item.id]) {
        placed[item.id] = binId
        sfx('ok')
        if (allDone()) {
          // 上报完成态快照（itemId→binId），服务端按 item.bin 独立复核
          if (scored()) reportAnswer(props.phase!, props.qIndex!, { placed: { ...placed } })
          emit('solve')
        }
      } else {
        if (scored()) reportWrong(props.phase!, props.qIndex!)
        emit('wrong')
      }
    }
  })
}
</script>

<template>
  <div>
    <div class="cl-bins">
      <div
        v-for="b in q.bins"
        :key="b.id"
        class="cl-bin"
        :class="{ hint: hintActive && hintBinId === b.id }"
        :data-drop="b.id"
      >
        <div class="cl-bin-head"><span class="cl-bin-emoji">{{ b.emoji }}</span>{{ b.label }}</div>
        <div class="cl-bin-items">
          <button
            v-for="it in itemsOfBin(b.id)"
            :key="it.id"
            class="cl-chip locked"
            title="点一下取回"
            @click="unplace(it.id)"
          >{{ it.emoji }}</button>
        </div>
      </div>
    </div>
    <div class="cl-tray">
      <button
        v-for="it in q.items.filter(inTray)"
        :key="it.id"
        class="drag-piece cl-chip"
        @pointerdown="onGrab($event, it)"
      >{{ it.emoji }}</button>
    </div>
    <div class="center-note" style="margin-top: 8px;">拖一拖，把相同类的物品放进同一个家</div>
  </div>
</template>
