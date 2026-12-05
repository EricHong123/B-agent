<script setup lang="ts">
import { computed } from 'vue'
import { SHAPES } from '../data/shapes'

const props = withDefaults(defineProps<{
  shape: string
  size?: number
  color?: string
  ghost?: boolean
}>(), { size: 56, color: '', ghost: false })

const d = computed(() => SHAPES[props.shape] || SHAPES.circle)
const fill = computed(() => (props.ghost ? 'transparent' : props.color || 'var(--fox)'))
</script>

<template>
  <svg
    class="shape-icon"
    :width="size"
    :height="size"
    viewBox="0 0 100 100"
    aria-hidden="true"
  >
    <path
      :d="d"
      :fill="fill"
      :stroke="ghost ? 'var(--sub, #8d7c70)' : 'rgba(0,0,0,0.08)'"
      :stroke-width="ghost ? 5 : 0"
      :stroke-dasharray="ghost ? '10 8' : 'none'"
      stroke-linejoin="round"
    />
  </svg>
</template>
