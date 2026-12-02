import { useEffect, useRef, type ReactNode } from 'react'

export type MotionMode = 'off' | 'pointer' | 'random'
type Pose = [number, number]
const center: Pose = [0, 0]
const clamp = (n: number) => Math.max(-1, Math.min(1, n))
const lerp = (a: number, b: number, fraction: number) => a + (b - a) * fraction

export function VisualField({ mode, children }: { mode: MotionMode; children: ReactNode }) {
  const layer = useRef<HTMLDivElement>(null)
  const pose = useRef<Pose>(center)

  useEffect(() => {
    const element = layer.current
    if (!element) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let pointer: Pose = center
    let from = pose.current
    let to: Pose = center
    let start = performance.now()
    let duration = 0
    let last = start

    function write([x, y]: Pose) {
      if (!element) return
      const scale = 1 + Math.max(Math.abs(x), Math.abs(y)) * .22
      element.style.transform = 'perspective(950px) translate3d(' + (x * -28).toFixed(1) + 'px,' +
        (y * -21).toFixed(1) + 'px,0) rotateX(' + (y * 5).toFixed(2) + 'deg) rotateY(' +
        (x * -6).toFixed(2) + 'deg) scale(' + scale.toFixed(4) + ')'
    }

    function tick(now: number) {
      frame = 0
      if (reduced.matches) {
        pose.current = center
        element?.style.removeProperty('transform')
        return
      }
      const dt = Math.min(48, now - last)
      last = now
      if (mode === 'random') {
        if (now >= start + duration) {
          from = pose.current
          to = [(Math.random() * 2 - 1) * .86, (Math.random() * 2 - 1) * .74]
          start = now
          duration = 4300 + Math.random() * 2600
        }
        const percent = (now - start) / duration
        const eased = percent * percent * (3 - 2 * percent)
        pose.current = [lerp(from[0], to[0], eased), lerp(from[1], to[1], eased)]
      } else {
        const destination = mode === 'pointer' ? pointer : center
        const amount = 1 - Math.exp(-dt / 185)
        pose.current = [lerp(pose.current[0], destination[0], amount), lerp(pose.current[1], destination[1], amount)]
      }
      if (mode === 'off' && Math.hypot(...pose.current) < .002) {
        pose.current = center
        element?.style.removeProperty('transform')
        return
      }
      write(pose.current)
      frame = requestAnimationFrame(tick)
    }

    const move = (event: PointerEvent) => {
      if (event.pointerType === 'touch' && (!(event.target instanceof Element) || !event.target.closest('.media-stage'))) return
      pointer = [
        clamp(event.clientX / innerWidth * 2 - 1),
        clamp(event.clientY / innerHeight * 2 - 1),
      ]
    }
    const reset = () => { pointer = center }
    if (mode === 'pointer') {
      window.addEventListener('pointermove', move, { passive: true })
      window.addEventListener('pointercancel', reset)
      window.addEventListener('pointerup', reset)
      document.documentElement.addEventListener('pointerleave', reset)
    }
    const wake = () => { if (!frame) frame = requestAnimationFrame(tick) }
    reduced.addEventListener('change', wake)
    wake()
    return () => {
      cancelAnimationFrame(frame)
      reduced.removeEventListener('change', wake)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointercancel', reset)
      window.removeEventListener('pointerup', reset)
      document.documentElement.removeEventListener('pointerleave', reset)
    }
  }, [mode])

  return <div className="visual-field"><div ref={layer} className="visual-plane" data-motion={mode}>{children}</div></div>
}
