import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Settings2, X } from 'lucide-react'
import { defaults, type Settings } from '../engine/composition'
import { cueAt, type Cue, type Lyrics } from '../engine/lyrics'
import { LyricCanvas } from './LyricCanvas'
import { SettingsPanel } from './SettingsPanel'
import { clock, PlayerDock } from './PlayerDock'
import { StageArtwork } from './StageArtwork'
import { stageArtwork } from '../services/indexedTracks'

export interface MediaSource { url: string; title: string; artist: string; video?: boolean; local?: boolean }
const filters = [
  { label: 'Bass', kind: 'lowshelf', frequency: 180 },
  { label: 'Mids', kind: 'peaking', frequency: 1150 },
  { label: 'Treble', kind: 'highshelf', frequency: 4400 },
] as const
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]
const pref = 'offbeat:studio-settings'
function savedSettings(): Settings {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(pref) ?? '{}') } }
  catch { return defaults }
}
export function Studio({ source, lyrics, provider }: { source: MediaSource; lyrics: Lyrics; provider: ReactNode }) {
  const media = useRef<HTMLMediaElement | null>(null)
  const overlay = useRef<HTMLDialogElement>(null)
  const analysis = useRef<{ context: AudioContext; analyser: AnalyserNode; bands: BiquadFilterNode[] } | null>(null)
  const [settings, setSettings] = useState(savedSettings)
  const [seed, setSeed] = useState(newSeed)
  const [time, setTime] = useState(0)
  const [length, setLength] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [busy, setBusy] = useState(false)
  const [rate, setRate] = useState(1)
  const [volume, setVolume] = useState(0.75)
  const [equalizer, setEqualizer] = useState([0, 0, 0])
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
    analysis.current?.bands.forEach((band, index) => { band.gain.value = equalizer[index] })
  }, [equalizer])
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
        const bands = filters.map(({ kind, frequency }, index) => {
          const band = context.createBiquadFilter()
          band.type = kind
          band.frequency.value = frequency
          band.gain.value = equalizer[index]
          return band
        })
        let input: AudioNode = context.createMediaElementSource(element)
        for (const band of bands) input = input.connect(band)
        input.connect(analyser).connect(context.destination)
        analysis.current = { context, analyser, bands }
      } catch { /* Native playback remains available without analysis. */ }
    }
    void analysis.current?.context.resume().catch(() => undefined)
    setStageError('')
    void element.play().catch(() => setStageError('Playback could not start. Check the media format.'))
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

  return <>
    <section className="media-stage local-stage" ref={background} aria-label="Lyric visualizer" data-playing={playing}>
      {!source.video && !backdrop && <StageArtwork />}
      {source.video ? <video {...mediaProps} playsInline aria-label="Imported video" /> : <audio {...mediaProps} />}
      <div className={'lyrics-space' + (source.video || backdrop || settings.background !== 'charcoal' ? '' : ' with-art')}>
        <LyricCanvas cue={cue} index={current} seed={seed} settings={settings} duration={cueLength}
          emphasis={emphasized} playing={playing} energy={settings.background === 'reactive' ? energy : 0}
          media={media} backdrop={backdrop} activeWord={activeWord} />
      </div>
    </section>
    <PlayerDock title={source.title} artist={source.artist} artwork={backdrop || stageArtwork} provider={provider}
      time={time} duration={length} playing={playing} toggle={toggle} seek={length ? value => {
        if (media.current) { media.current.currentTime = value; setTime(value) }
      } : undefined}
      status={stageError || (busy ? 'Buffering…' : undefined)}
      mixer={{
        volume, setVolume, bands: filters.map(({ label }, index) => ({
          label, value: equalizer[index],
          set: value => setEqualizer(current => current.map((previous, band) => band === index ? value : previous)),
        })),
        extra: <select value={rate} aria-label="Playback speed" onChange={event => setRate(Number(event.target.value))}>
          {[0.5, 0.75, 1, 1.25, 1.5, 2].map(value => <option key={value} value={value}>{value}× speed</option>)}
        </select>,
      }}
      controls={<button type="button" title="Lyric settings" aria-label="Lyric settings" className="control-icon"
        onClick={() => overlay.current?.showModal()}><Settings2 size={18} /></button>} />
    <dialog ref={overlay} className="glass stage-modal" aria-label="Lyric settings">
      <div className="modal-title"><h2>Lyric settings</h2><form method="dialog"><button className="control-icon" aria-label="Close"><X size={19} /></button></form></div>
      <SettingsPanel settings={settings} update={setSettings} regenerate={() => setSeed(newSeed())} />
      <label className="file-label">Background image<input type="file" accept="image/*"
        onChange={e => { const file = e.target.files?.[0]; if (file) setBackdrop(URL.createObjectURL(file)) }} /></label>
      {backdrop && <button type="button" className="text-action" onClick={() => setBackdrop(undefined)}>Remove image</button>}
      {!lyrics.cues.length && plainLines.length > 0 && <div className="manual-editor">
        <button type="button" className="text-action" aria-expanded={editor} onClick={() => setEditor(!editor)}>Time plain lyrics</button>
        {editor && <div>
          <p>{plainLines[stamped.length] ?? 'All lines are marked.'}</p>
          <button type="button" className="pill-action" onClick={mark} disabled={stamped.length === plainLines.length}>Mark at {clock(time)}</button>
          <button type="button" className="text-action" disabled={!stamped.length} onClick={() => setStamped(stamped.slice(0, -1))}>Undo mark</button>
        </div>}
      </div>}
    </dialog>
  </>
}
