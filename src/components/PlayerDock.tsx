import { useId, useState, type CSSProperties, type ReactNode } from 'react'
import { Disc3, ExternalLink, FastForward, Pause, Play, Rewind, SlidersHorizontal, Volume2 } from 'lucide-react'

export function clock(seconds = 0) {
  const time = Number.isFinite(seconds) ? Math.max(0, seconds) : 0
  return Math.floor(time / 60) + ':' + String(Math.floor(time % 60)).padStart(2, '0')
}

export interface Band {
  label: string; value: number; set: (value: number) => void
}

export function PlayerDock({ title, artist, artwork, provider, time, duration, playing, toggle, seek, link, mixer, status, controls }: {
  title: string; artist: string; artwork?: string; provider: ReactNode; time: number; duration: number; playing: boolean
  toggle?: () => void; seek?: (time: number) => void; link?: string
  mixer: { volume?: number; setVolume?: (value: number) => void; bands?: Band[]; message?: string; extra?: ReactNode }
  status?: string; controls?: ReactNode
}) {
  const [eqOpen, setEqOpen] = useState(false)
  const eqId = useId()
  const progress = duration ? Math.min(100, time / duration * 100) : 0

  return <footer className="player-strip">
    <div className="provider-slot">{provider}</div>
    <section className="glass player-dock" aria-label="Now playing">
      <div className="now-playing">
        <span className="dock-cover">{artwork ? <img src={artwork} alt="" /> : <Disc3 size={23} aria-hidden="true" />}</span>
        <div className="now-copy">
          <h1>{title}</h1>
          <p>{artist}</p>
        </div>
        {link && <a className="control-icon track-link" title="Open original track" aria-label="Open original track"
          href={link} target="_blank" rel="noopener"><ExternalLink size={17} /></a>}
        {controls}
      </div>
      <div className="seek-row">
        <time>{clock(time)}</time>
        <input type="range" aria-label="Seek" min="0" max={duration || 1} step="0.01" value={time}
          disabled={!seek || !duration} onChange={event => seek?.(event.target.valueAsNumber)}
          style={{ '--progress': progress + '%' } as CSSProperties} />
        <time>{duration ? clock(duration) : '–:––'}</time>
      </div>
      <div className="transport-buttons">
        <button type="button" className="control-icon" aria-label="Back 10 seconds" disabled={!seek} onClick={() => seek?.(Math.max(0, time - 10))}><Rewind size={21} fill="currentColor" /></button>
        {toggle ? <button type="button" className="dock-play" aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>
          {playing ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}
        </button> : link ? <a href={link} target="_blank" rel="noopener" className="dock-play" aria-label="Play on provider"><Play size={24} fill="currentColor" /></a>
          : <button type="button" className="dock-play" aria-label="Play" disabled><Play size={24} fill="currentColor" /></button>}
        <button type="button" className="control-icon" aria-label="Forward 10 seconds" disabled={!seek} onClick={() => seek?.(Math.min(duration, time + 10))}><FastForward size={21} fill="currentColor" /></button>
      </div>
      {status && <p className="dock-status" role="status">{status}</p>}
    </section>
    <div className="eq-slot">
      <button type="button" className="glass eq-trigger" aria-expanded={eqOpen} aria-controls={eqId} onClick={() => setEqOpen(!eqOpen)}
        onKeyDown={event => { if (event.key === 'Escape') setEqOpen(false) }}>
        <SlidersHorizontal size={19} aria-hidden="true" /><span>EQ</span>
      </button>
      <div className="glass eq-popover" id={eqId} data-expanded={eqOpen} inert={!eqOpen} aria-hidden={!eqOpen}
        onKeyDown={event => { if (event.key === 'Escape') { setEqOpen(false); event.currentTarget.parentElement?.querySelector('button')?.focus() } }}>
        <h2>Equalizer</h2>
        {mixer.bands?.map(band => <label key={band.label} className="band">
          <span>{band.label}</span><output>{band.value > 0 && '+'}{band.value} dB</output>
          <input type="range" min="-12" max="12" step="1" value={band.value} aria-label={band.label} onChange={event => band.set(event.target.valueAsNumber)} />
        </label>)}
        {mixer.setVolume && <label className="mix-volume"><Volume2 size={17} aria-hidden="true" />
          <input type="range" min="0" max="1" step=".01" aria-label="Volume" value={mixer.volume}
            onChange={event => mixer.setVolume?.(event.target.valueAsNumber)} />
        </label>}
        {mixer.message && <p>{mixer.message}</p>}
        {mixer.extra}
      </div>
    </div>
  </footer>
}
