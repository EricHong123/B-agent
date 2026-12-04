// 通用指针拖拽助手（Pointer Events，触屏/鼠标统一）。
// 协议：拖起元素跟随指针；松手时用 elementFromPoint 命中最近的 [data-drop] 区域并回调。
// 落点判定完全交给调用方（命中槽位形状是否匹配等）；助手只负责位移/高亮/清理。

export interface DragHandlers {
  onGrab?: () => void
  onDrop?: (target: HTMLElement | null) => void
}

function zoneAt(x: number, y: number): HTMLElement | null {
  const el = document.elementFromPoint(x, y)
  return el ? (el.closest('[data-drop]') as HTMLElement | null) : null
}

function clearHot(root: ParentNode | null): void {
  root?.querySelectorAll('.drop-hot').forEach((n) => n.classList.remove('drop-hot'))
}

export function attachDrag(el: HTMLElement, h: DragHandlers): void {
  let sx = 0
  let sy = 0
  let dragging = false

  const down = (e: PointerEvent) => {
    if (el.dataset.used === '1') return
    dragging = true
    sx = e.clientX
    sy = e.clientY
    try { el.setPointerCapture(e.pointerId) } catch { /* noop */ }
    el.classList.add('dragging')
    h.onGrab?.()
    e.preventDefault()
  }
  const move = (e: PointerEvent) => {
    if (!dragging) return
    const dx = e.clientX - sx
    const dy = e.clientY - sy
    el.style.transform = `translate(${dx}px, ${dy}px) scale(1.12)`
    const t = zoneAt(e.clientX, e.clientY)
    const scope = el.closest('.qcard') || document
    clearHot(scope)
    if (t) t.classList.add('drop-hot')
  }
  const up = (e: PointerEvent) => {
    if (!dragging) return
    dragging = false
    el.classList.remove('dragging')
    el.style.transform = ''
    const scope = el.closest('.qcard') || document
    clearHot(scope)
    const t = zoneAt(e.clientX, e.clientY)
    if (h.onDrop) h.onDrop(t)
  }

  el.addEventListener('pointerdown', down)
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', up)
}
