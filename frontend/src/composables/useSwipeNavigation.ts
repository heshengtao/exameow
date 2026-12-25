import { computed, ref } from 'vue'

export interface SwipeNavOptions {
  threshold?: number
  lockDistance?: number
  damping?: number
  canNavigate?: (dir: 'next' | 'prev') => boolean
}

function isGestureBlockedEl(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false
  const tag = target.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return target.closest('input, textarea, select, a') !== null
}

function isInsideHorizontalScrollable(target: EventTarget | null, boundary: HTMLElement | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false
  let el: HTMLElement | null = target
  while (el && el !== boundary) {
    if (el.scrollWidth > el.clientWidth + 1) {
      const overflowX = getComputedStyle(el).overflowX
      if (overflowX === 'auto' || overflowX === 'scroll') return true
    }
    el = el.parentElement
  }
  return false
}

export function useSwipeNavigation(
  onNavigate: (dir: 'next' | 'prev') => boolean | void,
  onCommit: (direction: 'next' | 'prev', offset: number, width: number) => void,
  options: SwipeNavOptions = {},
) {
  const {
    threshold = 72,
    lockDistance = 14,
    damping = 0.55,
    canNavigate,
  } = options

  const slideOffset = ref(0)
  const animating = ref(false)
  const snapping = ref(false)
  const transitioning = computed(() => animating.value || snapping.value)

  let attachedEl: HTMLElement | null = null
  let isDragging = false
  let axis: 'undecided' | 'horizontal' | 'vertical' = 'undecided'
  let startX = 0
  let startY = 0
  let elWidth = 0
  let suppressClick = false
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null

  function clearFallbackTimer() {
    if (fallbackTimer !== null) {
      clearTimeout(fallbackTimer)
      fallbackTimer = null
    }
  }

  function finishAnimation() {
    clearFallbackTimer()
    animating.value = false
    snapping.value = false
    slideOffset.value = 0
  }

  function snapBack() {
    clearFallbackTimer()
    if (Math.abs(slideOffset.value) > 0.5) {
      snapping.value = true
      slideOffset.value = 0
      fallbackTimer = setTimeout(() => {
        snapping.value = false
        fallbackTimer = null
      }, 320)
    } else {
      snapping.value = false
      slideOffset.value = 0
    }
  }

  function commit(direction: 'next' | 'prev', offset: number) {
    if (animating.value) return
    clearFallbackTimer()
    snapping.value = false
    animating.value = true
    elWidth = attachedEl?.offsetWidth || elWidth
    onCommit(direction, offset, elWidth)
    fallbackTimer = setTimeout(() => {
      finishAnimation()
    }, 340)
  }

  function computeDampedOffset(totalDx: number): number {
    const sign = Math.sign(totalDx)
    const effective = Math.abs(totalDx) - lockDistance
    if (effective <= 0) return 0
    const dir: 'next' | 'prev' = totalDx < 0 ? 'next' : 'prev'
    if (canNavigate && !canNavigate(dir)) {
      return sign * Math.min(44, Math.pow(effective, 0.7) * 1.3)
    }
    const maxTravel = elWidth > 0 ? elWidth * 0.55 : 220
    return sign * Math.min(maxTravel, effective * damping)
  }

  function beginDrag(clientX: number, clientY: number) {
    clearFallbackTimer()
    snapping.value = false
    startX = clientX
    startY = clientY
    elWidth = attachedEl?.offsetWidth || elWidth
    isDragging = true
    axis = 'undecided'
    suppressClick = false
    slideOffset.value = 0
  }

  function updateDrag(clientX: number, clientY: number, preventDefault?: () => void) {
    if (!isDragging || axis === 'vertical') return
    const totalDx = clientX - startX
    const totalDy = clientY - startY
    const absDx = Math.abs(totalDx)
    const absDy = Math.abs(totalDy)

    if (axis === 'undecided') {
      if (Math.max(absDx, absDy) < lockDistance) return
      if (absDx > absDy * 1.4) {
        axis = 'horizontal'
      } else {
        axis = 'vertical'
        return
      }
    }

    preventDefault?.()
    suppressClick = true
    slideOffset.value = computeDampedOffset(totalDx)
  }

  function endDrag(clientX: number, cancelled = false) {
    if (!isDragging) return
    isDragging = false
    const currentAxis = axis
    axis = 'undecided'

    if (cancelled || currentAxis !== 'horizontal') {
      suppressClick = false
      snapBack()
      return
    }

    const totalDx = clientX - startX
    if (Math.abs(totalDx) >= threshold) {
      const dir: 'next' | 'prev' = totalDx < 0 ? 'next' : 'prev'
      if (canNavigate && !canNavigate(dir)) {
        suppressClick = false
        snapBack()
        return
      }
      const allowed = onNavigate(dir)
      if (allowed === false) {
        suppressClick = false
        snapBack()
        return
      }
      commit(dir, slideOffset.value)
    } else {
      suppressClick = false
      snapBack()
    }
  }

  // ── Keyboard ──
  function handleKeydown(e: KeyboardEvent) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return
    if (animating.value) return

    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      if (canNavigate && !canNavigate('prev')) return
      if (onNavigate('prev') !== false) commit('prev', 0)
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      if (canNavigate && !canNavigate('next')) return
      if (onNavigate('next') !== false) commit('next', 0)
    }
  }

  // ── Touch ──
  function handleTouchStart(e: TouchEvent) {
    if (animating.value || isGestureBlockedEl(e.target) || isInsideHorizontalScrollable(e.target, attachedEl) || e.touches.length !== 1) return
    beginDrag(e.touches[0]!.clientX, e.touches[0]!.clientY)
  }

  function handleTouchMove(e: TouchEvent) {
    if (!isDragging || e.touches.length !== 1) return
    updateDrag(e.touches[0]!.clientX, e.touches[0]!.clientY, () => e.preventDefault())
  }

  function handleTouchEnd(e: TouchEvent) {
    endDrag(e.changedTouches[0]?.clientX ?? startX, false)
  }

  function handleTouchCancel() {
    endDrag(startX, true)
  }

  // Suppress the click fired after a swipe on interactive elements (option buttons).
  // Registered in capture phase so it intercepts before the button's own click handler.
  function handleClickCapture(e: MouseEvent) {
    if (!suppressClick) return
    e.preventDefault()
    e.stopPropagation()
    suppressClick = false
  }

  // ── Mouse drag ──
  function handleMouseDown(e: MouseEvent) {
    if (animating.value || isGestureBlockedEl(e.target) || isInsideHorizontalScrollable(e.target, attachedEl)) return
    beginDrag(e.clientX, e.clientY)
    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)
  }

  function handleMouseMove(e: MouseEvent) {
    updateDrag(e.clientX, e.clientY)
  }

  function handleMouseUp(e: MouseEvent) {
    document.removeEventListener('mousemove', handleMouseMove)
    document.removeEventListener('mouseup', handleMouseUp)
    endDrag(e.clientX, false)
  }

  // ── Attach / Detach ──
  function attach(el: HTMLElement) {
    attachedEl = el
    elWidth = el.offsetWidth
    window.addEventListener('keydown', handleKeydown)
    el.addEventListener('touchstart', handleTouchStart, { passive: true })
    el.addEventListener('touchmove', handleTouchMove, { passive: false })
    el.addEventListener('touchend', handleTouchEnd)
    el.addEventListener('touchcancel', handleTouchCancel)
    el.addEventListener('mousedown', handleMouseDown)
    el.addEventListener('click', handleClickCapture, true)
  }

  function detach(el: HTMLElement) {
    clearFallbackTimer()
    window.removeEventListener('keydown', handleKeydown)
    el.removeEventListener('touchstart', handleTouchStart)
    el.removeEventListener('touchmove', handleTouchMove)
    el.removeEventListener('touchend', handleTouchEnd)
    el.removeEventListener('touchcancel', handleTouchCancel)
    el.removeEventListener('mousedown', handleMouseDown)
    el.removeEventListener('click', handleClickCapture, true)
    document.removeEventListener('mousemove', handleMouseMove)
    document.removeEventListener('mouseup', handleMouseUp)
    if (attachedEl === el) attachedEl = null
    isDragging = false
    axis = 'undecided'
    suppressClick = false
    animating.value = false
    snapping.value = false
    slideOffset.value = 0
  }

  return {
    slideOffset,
    animating,
    transitioning,
    triggerSlide: commit,
    finishAnimation,
    attach,
    detach,
  }
}
