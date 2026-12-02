import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Maximize, Minimize, Pause, Play, RotateCcw, SlidersHorizontal, Volume2 } from 'lucide-react'
import { defaults, type Settings } from '../engine/composition'
import { cueAt, type Cue, type Lyrics } from '../engine/lyrics'
import { LyricCanvas } from './LyricCanvas'
import { SettingsPanel } from './SettingsPanel'

export interface MediaSource { url: string; title: string; artist: string; video?: boolean; local?: boolean }
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]
const pref = 'offbeat:studio-settings'
function savedSettings(): Settings {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(pref) ?? '{}') } }
  catch { return defaults }
}
export function clock(seconds = 0) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}

export function Studio({ source, lyrics, onBack }: { source: MediaSource; lyrics: Lyrics; onBack: () => void }) {
  const media = useRef<HTMLMediaElement | null>(null)
  const root = useRef<HTMLElement>(null)
  const overlay = useRef<HTMLDialogElement>(null)
  const analysis = useRef<{ context: AudioContext; analyser: AnalyserNode } | null>(null)
  const [settings, setSettings] = useState(savedSettings)
  const [seed, setSeed] = useState(newSeed)
  const [time, setTime] = useState(0)
  const [length, setLength] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [full, setFull] = useState(false)
  const [busy, setBusy] = useState(false)
  const [rate, setRate] = useState(1)
  const [volume, setVolume] = useState(0.75)
  const [stageError, setStageError] = useState('')
  const [backdrop, setBackdrop] = useState<string>()
  const [editor, setEditor] = useState(false)
  const [stamped, setStamped] = useState<Cue[]>([])
  const [current, setCurrent] = useState(-1)
  const [activeWord, setActiveWord] = useState(-1)
  const [energy, setEnergy] = useState(0)
  const plainLines = useMemo(() => lyrics.instrumental ? [] : lyrics.plain.split(/\r?\n/).filter(line => line.trim()), [lyrics])
  const cues = lyrics.cues.length ? lyrics.cues : stamped
  const cue = cues[current]
  const next = cues[current + 1]
  const emphasized = Boolean(cue && cues.some((line, i) => i !== current && line.text === cue.text))
  const cueLength = cue ? Math.max(0.1, (cue.until ?? next?.at ?? (length || cue.at + 4)) - cue.at) : 4
  const background = useRef<HTMLDivElement>(null)
  const phraseEnergy = useRef(new Map<Cue, number>())

  useEffect(() => {
    try { localStorage.setItem(pref, JSON.stringify(settings)) } catch { /* Private browsing may disable storage. */ }
  }, [settings])
  useEffect(() => {
    if (media.current) {
      media.current.playbackRate = rate
      media.current.volume = volume
    }
  }, [rate, volume])
  useEffect(() => {
    const onFull = () => setFull(document.fullscreenElement === root.current)
    document.addEventListener('fullscreenchange', onFull)
    return () => { document.removeEventListener('fullscreenchange', onFull) }
  }, [])
  useEffect(() => () => { void analysis.current?.context.close() }, [])
  useEffect(() => () => { if (backdrop) URL.revokeObjectURL(backdrop) }, [backdrop])

  useEffect(() => {
    const element = media.current
    if (!element) return
    let handle = 0
    let actualIndex = -2
    let wordIndex = -2
    let updateAt = -Infinity
    let power = 0
    const bytes = new Uint8Array(256)
    const sample = (now: number, force = false) => {
      const position = element.currentTime
      const nextIndex = cueAt(cues, position + settings.offset)
      const nextWord = cues[nextIndex]?.words?.findLastIndex(word => word.at <= position + settings.offset) ?? -1
      if (nextWord !== wordIndex) {
        wordIndex = nextWord
        setActiveWord(nextWord)
      }
      if (analysis.current && !element.paused && !element.seeking) {
        analysis.current.analyser.getByteTimeDomainData(bytes)
        const rms = Math.sqrt(bytes.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / bytes.length)
        power = power * 0.85 + Math.min(1, rms * 5) * 0.15
        if (settings.background === 'reactive') background.current?.style.setProperty('--energy', String(power))
      }
      if (nextIndex !== actualIndex) {
        actualIndex = nextIndex
        setCurrent(nextIndex)
        const line = cues[nextIndex]
        if (line && !phraseEnergy.current.has(line)) {
          phraseEnergy.current.set(line, power > 0.5 ? 0.65 : power > 0.15 ? 0.3 : 0)
        }
        setEnergy(line ? phraseEnergy.current.get(line) ?? 0 : 0)
      }
      if (force || now - updateAt > 100) {
        setTime(position)
        updateAt = now
      }
    }
    const tick = (now: number) => { sample(now); if (!element.paused) handle = requestAnimationFrame(tick) }
    const reset = () => { cancelAnimationFrame(handle); sample(performance.now(), true); if (!element.paused) handle = requestAnimationFrame(tick) }
    const events = ['play', 'pause', 'timeupdate', 'seeked', 'ended', 'loadedmetadata']
    events.forEach(event => element.addEventListener(event, reset))
    reset()
    return () => { cancelAnimationFrame(handle); events.forEach(event => element.removeEventListener(event, reset)) }
  }, [cues, settings.offset, settings.background])

  function toggle() {
    const element = media.current
    if (!element) return
    if (!element.paused) { element.pause(); return }
    if (!analysis.current && typeof AudioContext !== 'undefined') {
      try {
        const context = new AudioContext()
        const analyser = context.createAnalyser()
        analyser.fftSize = 256
        context.createMediaElementSource(element).connect(analyser).connect(context.destination)
        analysis.current = { context, analyser }
      } catch { /* Native playback remains available without analysis. */ }
    }
    void analysis.current?.context.resume().catch(() => undefined)
    setStageError('')
    void element.play().catch(() => setStageError('Playback could not start. Check the media format.'))
  }

  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await root.current?.requestFullscreen()
    } catch { setStageError('Fullscreen is unavailable in this browser.') }
  }

  function mark() {
    if (!media.current || stamped.length >= plainLines.length) return
    const at = media.current.currentTime
    if (stamped.length && at <= stamped[stamped.length - 1].at) {
      setStageError('Seek past the last mark or undo it first.')
      return
    }
    setStageError('')
    setStamped([...stamped, { at, text: plainLines[stamped.length] }])
  }

  const mediaProps = {
    src: source.url, preload: 'metadata' as const,
    ref: (element: HTMLMediaElement | null) => { media.current = element },
    onLoadedMetadata: () => setLength(Number.isFinite(media.current?.duration) ? media.current!.duration : 0),
    onPlaying: () => { setPlaying(true); setBusy(false) },
    onWaiting: () => { setBusy(true); setPlaying(false) },
    onPause: () => { setPlaying(false); setBusy(false) },
    onEnded: () => setPlaying(false),
    onError: () => setStageError('This media format could not be played.'),
  }

  return <section ref={root} className="studio">
    <header className="studio-header">
      <button type="button" className="quiet" onClick={onBack}><ArrowLeft size={18} /> Back to discovery</button>
      <div className="studio-title"><strong>{source.title}</strong><span>{source.artist}</span></div>
      <button type="button" className="quiet" onClick={() => overlay.current?.showModal()}><SlidersHorizontal size={18} /> <span>Settings</span></button>
    </header>
    <div className="stage" ref={background} data-playing={playing}>
      {source.video ? <video {...mediaProps} playsInline aria-label="Imported video" /> : <audio {...mediaProps} />}
      <LyricCanvas cue={cue} index={current} seed={seed} settings={settings} duration={cueLength}
        emphasis={emphasized} playing={playing} energy={settings.background === 'reactive' ? energy : 0}
        media={media} backdrop={backdrop} activeWord={activeWord} />
      {!cue && <div className="idle-phrase">{lyrics.instrumental ? 'Instrumental' : cues.length ? source.title : 'No timed lyrics'}</div>}
    </div>
    {stageError && <p className="stage-status" role="alert">{stageError}</p>}
    {busy && <p className="stage-status" role="status">Buffering…</p>}
    <footer className="transport">
      <button type="button" className="play-button" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>
        {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
      </button>
      <button type="button" className="icon-button" aria-label="Restart" onClick={() => { if (media.current) media.current.currentTime = 0 }}>
        <RotateCcw size={18} />
      </button>
      <span className="time">{clock(time)}</span>
      <input aria-label="Seek" type="range" min="0" max={length || 1} step="0.01" value={time} disabled={!length}
        onChange={e => { if (media.current) { media.current.currentTime = e.target.valueAsNumber; setTime(e.target.valueAsNumber) } }} />
      <span className="time">{clock(length)}</span>
      <label className="volume"><Volume2 size={16} /><input type="range" aria-label="Volume" min="0" max="1" step="0.01"
        value={volume} onChange={e => setVolume(e.target.valueAsNumber)} /></label>
      <select value={rate} aria-label="Playback speed" onChange={e => setRate(Number(e.target.value))}>
        {[0.5, 0.75, 1, 1.25, 1.5, 2].map(value => <option key={value} value={value}>{value}×</option>)}
      </select>
      <button type="button" className="icon-button" aria-label={full ? 'Exit fullscreen' : 'Fullscreen'} onClick={() => void fullscreen()}>
        {full ? <Minimize size={18} /> : <Maximize size={18} />}
      </button>
    </footer>
    {!lyrics.cues.length && plainLines.length > 0 && <div className="manual-editor">
      <button type="button" className="secondary" aria-expanded={editor} onClick={() => setEditor(!editor)}>Time plain lyrics</button>
      {editor && <div>
        <p>{plainLines[stamped.length] ?? 'All lines are marked.'}</p>
        <button type="button" className="secondary" onClick={mark} disabled={stamped.length === plainLines.length}>Mark at {clock(time)}</button>
        <button type="button" className="quiet" disabled={!stamped.length} onClick={() => setStamped(stamped.slice(0, -1))}>Undo mark</button>
      </div>}
    </div>}
    <dialog ref={overlay} className="modal">
      <div className="modal-head"><h2>Studio settings</h2><form method="dialog"><button className="quiet">Close</button></form></div>
      <SettingsPanel settings={settings} update={setSettings} regenerate={() => setSeed(newSeed())} />
      <label className="file-label">Background image<input type="file" accept="image/*"
        onChange={e => { const file = e.target.files?.[0]; if (file) setBackdrop(URL.createObjectURL(file)) }} /></label>
      {backdrop && <button type="button" className="quiet" onClick={() => setBackdrop(undefined)}>Remove image</button>}
    </dialog>
  </section>
}
