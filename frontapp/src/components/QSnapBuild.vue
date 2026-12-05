<script setup lang="ts">
// 图形拼搭题（snapBuild）：把图形块拖进对应形状的幽灵槽位。
// 交互：Pointer 拖拽（触屏/鼠标统一，见 dragDrop.ts）；放对 → 锁定并发出音效；放错 → 弹回并计一次失误。
// 槽位支持 px/py 百分比坐标拼「造型」（如三角形屋顶 + 方形墙 = 小房子），默认横排。
import { reactive } from 'vue'
import { sfx } from '../voice'
import { reportAnswer, reportWrong } from '../grading'
import ShapeIcon from './ShapeIcon.vue'
import { attachDrag } from './dragDrop'

const props = defineProps<{ q: any; hintActive?: boolean; phase?: string; qIndex?: number }>()
const emit = defineEmits(['solve', 'wrong'])

// slotId → pieceId
const placed = reactive<Record<string, string>>({})

const positioned = () => props.q.slots.some((s: any) => s.px !== undefined || s.py !== undefined)

const scored = () => (props.phase === 'practice' || props.phase === 'test') && typeof props.qIndex === 'number'

function usedPiece(pieceId: string): boolean {
  return Object.values(placed).includes(pieceId)
}
function slotFilled(slotId: string): boolean {
  return !!placed[slotId]
}
function pieceOfSlot(slotId: string): any {
  const pid = placed[slotId]
  return pid ? props.q.pieces.find((p: any) => p.id === pid) : null
}
function allDone(): boolean {
  return props.q.slots.every((s: any) => placed[s.id])
}

function onGrab(e: PointerEvent, piece: any) {
  if (usedPiece(piece.id)) return
  const el = e.currentTarget as HTMLElement
  attachDrag(el, {
    onDrop: (target) => {
      if (!target) return
      const slotId = target.getAttribute('data-drop') || ''
      const slot = props.q.slots.find((s: any) => s.id === slotId)
      if (slot && slot.shape === piece.shape && !placed[slotId]) {
        placed[slotId] = piece.id
        el.dataset.used = '1'
        sfx('ok')
        if (allDone()) {
          // 上报完成态快照（slotId→pieceId），服务端按形状匹配规则独立复核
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
    <div class="snap-board" :class="{ positioned: positioned() }">
      <div
        v-for="s in q.slots"
        :key="s.id"
        class="snap-slot"
        :class="{ filled: slotFilled(s.id), hint: hintActive && !slotFilled(s.id) }"
        :data-drop="s.id"
        :style="positioned() ? { left: (s.px ?? 50) + '%', top: (s.py ?? 50) + '%' } : {}"
      >
        <ShapeIcon v-if="slotFilled(s.id)" :shape="pieceOfSlot(s.id)?.shape || s.shape" :size="72" :color="pieceOfSlot(s.id)?.color" />
        <ShapeIcon v-else :shape="s.shape" :size="72" ghost />
      </div>
    </div>
    <div class="snap-tray">
      <button
        v-for="p in q.pieces"
        :key="p.id"
        class="drag-piece"
        :class="{ used: usedPiece(p.id) }"
        :data-piece="p.id"
        @pointerdown="onGrab($event, p)"
      >
        <ShapeIcon :shape="p.shape" :size="64" :color="p.color" />
      </button>
    </div>
    <div class="center-note" style="margin-top: 8px;">按住图形块，拖到上面虚线位置松手</div>
  </div>
</template>
