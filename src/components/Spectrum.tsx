import { useEffect, useRef, type RefObject } from 'react'

export function Spectrum({ analyser, active }: { analyser: RefObject<AnalyserNode | null>; active: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    const node = analyser.current
    if (!context || !node) return
    const { width, height } = context.canvas
    const bins = new Uint8Array(node.frequencyBinCount)
    const columns = 30
    const maxBin = Math.floor(bins.length * Math.min(1, 30000 / node.context.sampleRate))
    let frame = 0
    let last = -Infinity

    function draw(now: number) {
      if (!context || !node) return
      if (now - last >= 38) {
        last = now
        node.getByteFrequencyData(bins)
        context.clearRect(0, 0, width, height)
        const step = width / columns
        for (let column = 0; column < columns; column++) {
          const lo = Math.floor(Math.pow(maxBin, column / columns))
          const hi = Math.max(lo + 1, Math.floor(Math.pow(maxBin, (column + 1) / columns)))
          let highest = 0
          for (let index = lo; index < hi; index++) highest = Math.max(highest, bins[index])
          const level = active ? highest / 255 : 0
          const bar = Math.max(2, Math.round(level * (height - 3)))
          context.fillStyle = level > .7 ? '#ffe3ef' : '#dc87a8'
          context.fillRect(Math.round(column * step), height - bar, Math.max(1, step - 3), bar)
        }
      }
      if (active) frame = requestAnimationFrame(draw)
    }
    draw(performance.now())
    return () => cancelAnimationFrame(frame)
  }, [analyser, active])

  return <canvas ref={canvas} className="eq-spectrum" width={540} height={110} role="img" aria-label="Live audio spectrum" />
}
