import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, RefObject } from 'react'
import { browserMeasure, compose, faces, type Settings } from '../engine/composition'
import { alignWords, type Cue } from '../engine/lyrics'

interface Props {
  cue?: Cue; index: number; seed: number; settings: Settings; duration: number; emphasis: boolean
  playing: boolean; energy: number; media: RefObject<HTMLMediaElement | null>; backdrop?: string; activeWord: number
}
const transitions = [
  [{ opacity: 1 }, { opacity: 1 }],
  [{ transform: 'translateY(10px)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }],
  [{ transform: 'scale(.96)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }],
  [{ transform: 'translateX(-10px)', opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }],
]

export function LyricCanvas({ cue, index, seed, settings, duration, emphasis, playing, energy, media, backdrop, activeWord }: Props) {
  const canvas = useRef<HTMLDivElement>(null)
  const phrase = useRef<HTMLDivElement>(null)
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 })
  const [loaded, setLoaded] = useState(false)

  useLayoutEffect(() => {
    const element = canvas.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setDimensions({
      width: entry.contentRect.width, height: entry.contentRect.height,
    }))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    let active = true
    Promise.allSettled(faces.map(face => document.fonts.load(
      [face.italic ? 'italic' : 'normal', face.weight, '24px', face.family].join(' '),
    ))).then(() => { if (active) setLoaded(true) })
    return () => { active = false }
  }, [])

  const layout = useMemo(() => {
    if (!cue?.text || !loaded || !dimensions.width || !dimensions.height) return undefined
    return compose(cue.text, index, seed, dimensions.width, dimensions.height, settings, browserMeasure, duration, emphasis, energy)
  }, [cue, loaded, index, seed, dimensions, settings, duration, emphasis, energy])
  const wordLines = useMemo(() => cue?.words?.length && layout ? alignWords(cue, layout.lines) : undefined, [cue, layout])

  useLayoutEffect(() => {
    if (!phrase.current || !layout || !cue || settings.reduced || settings.intensity === 0
      || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const length = Math.min(duration * 380, (settings.persistence ? 500 : 290) / settings.speed) * settings.intensity
    const entry = phrase.current.animate(transitions[layout.transition], {
      duration: length, easing: 'cubic-bezier(.23, 1, .32, 1)', fill: 'both',
    })
    // Sample the transition from the media clock, including after seeks.
    entry.pause()
    const element = media.current
    let frame = 0
    const sample = () => {
      const mediaTime = element?.currentTime ?? 0
      const elapsed = (mediaTime + settings.offset - cue.at) * 1000
      entry.currentTime = element?.paused && elapsed === 0 ? length : Math.max(0, Math.min(length, elapsed))
      if (playing && !element?.paused && Number(entry.currentTime) < length) frame = requestAnimationFrame(sample)
    }
    sample()
    const seek = () => { cancelAnimationFrame(frame); sample() }
    element?.addEventListener('seeked', seek)
    return () => { cancelAnimationFrame(frame); entry.cancel(); element?.removeEventListener('seeked', seek) }
  }, [cue, layout, duration, settings, media, playing])

  return <div ref={canvas} className={'lyric-canvas scene-' + settings.background + (settings.color === 'white' ? ' text-white' : '')}
    style={backdrop ? { backgroundImage: 'linear-gradient(#151412c9,#151412d9), url("' + backdrop + '")', color: '#f7f4ec' } : undefined}>
    {layout && <div className="line-position" style={{
      left: layout.x, top: layout.y, width: layout.boxW, minHeight: layout.boxH,
      transform: 'rotate(' + layout.rotation + 'deg)', textAlign: layout.align,
    }}>
      <div key={index + ':' + seed} ref={phrase} className="lyric-phrase" aria-label={cue?.text} style={{
        fontFamily: layout.face.family, fontWeight: layout.face.weight,
        fontSize: layout.size, lineHeight: layout.face.height,
        letterSpacing: layout.face.tracking + 'em', fontStyle: layout.face.italic ? 'italic' : 'normal',
      } as CSSProperties}>{wordLines ? wordLines.map((line, lineIndex) => <Fragment key={lineIndex}>
        {lineIndex > 0 && '\n'}
        {line.map((part, partIndex) => <span key={partIndex} className={activeWord >= 0 && part.index === activeWord ? 'active-word' : undefined}>{part.text}</span>)}
      </Fragment>) : layout.lines.join('\n')}</div>
    </div>}
  </div>
}
