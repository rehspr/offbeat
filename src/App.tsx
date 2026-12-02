import { useEffect, useRef, useState } from 'react'
import { AudioLines, ChevronDown, Maximize, Minimize, Upload, X } from 'lucide-react'
import { CatalogStage } from './components/CatalogStage'
import { StageSearch, type ProviderChoice } from './components/StageSearch'
import { Studio, type MediaSource } from './components/Studio'
import { demoArtist, demoLyrics, demoTitle } from './engine/demo'
import { parseLyrics, type Lyrics } from './engine/lyrics'
import { providerNames, type Track } from './providers/shared'
import { finishSpotifyAuth } from './providers/spotify'
import { needed } from './services/indexedTracks'

type Selection = { kind: 'catalog'; track: Track; open: boolean } | { kind: 'local'; source: MediaSource; lyrics: Lyrics }
const originalDemo: Selection = {
  kind: 'local', source: { title: demoTitle, artist: demoArtist, url: import.meta.env.BASE_URL + 'demo/signal-noise.wav' },
  lyrics: parseLyrics(demoLyrics),
}
const featured: Selection = { kind: 'catalog', track: needed, open: false }
const providerChoices = ['all', 'youtube', 'spotify', 'apple', 'soundcloud'] as const

export default function App() {
  const [choice, setChoice] = useState<{ current: Selection; version: number }>(() => ({
    current: location.hash === '#/studio/demo' ? originalDemo : featured, version: 0,
  }))
  const [provider, setProvider] = useState<ProviderChoice>('all')
  const [connected, setConnected] = useState(false)
  const [authMessage, setAuthMessage] = useState('')
  const [message, setMessage] = useState('')
  const [importing, setImporting] = useState(false)
  const [full, setFull] = useState(false)
  const scene = useRef<HTMLElement>(null)
  const imports = useRef<HTMLDialogElement>(null)
  const selected = choice.current
  const objectUrl = selected.kind === 'local' && selected.source.local ? selected.source.url : undefined

  useEffect(() => {
    void finishSpotifyAuth().then(success => {
      if (success) { setConnected(true); setProvider('spotify'); setAuthMessage('Spotify connected.') }
    }).catch(error => setAuthMessage(error instanceof Error ? error.message : 'Spotify could not connect.'))
  }, [])
  useEffect(() => () => { if (objectUrl) URL.revokeObjectURL(objectUrl) }, [objectUrl])
  useEffect(() => {
    const update = () => setFull(document.fullscreenElement === scene.current)
    document.addEventListener('fullscreenchange', update)
    return () => document.removeEventListener('fullscreenchange', update)
  }, [])

  function select(current: Selection) {
    setChoice(previous => ({ current, version: previous.version + 1 }))
  }

  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await scene.current?.requestFullscreen()
    } catch { setMessage('Fullscreen is unavailable in this browser.') }
  }

  const picker = <label className="glass provider-picker">
    <AudioLines size={17} aria-hidden="true" />
    <select aria-label="Music provider" value={provider} onChange={event => setProvider(event.target.value as ProviderChoice)}>
      {providerChoices.map(item => <option key={item} value={item}>{item === 'all' ? 'All providers' : providerNames[item]}</option>)}
    </select>
    <ChevronDown size={15} aria-hidden="true" />
  </label>

  return <main className="stage-shell" ref={scene}>
    <header className="stage-header">
      <button type="button" className="wordmark" aria-label="Offbeat featured track" onClick={() => select(featured)}><AudioLines size={24} /> offbeat</button>
      <StageSearch provider={provider} connected={connected} message={authMessage}
        onSelect={track => select({ kind: 'catalog', track, open: true })} />
      <div className="glass top-actions">
        <button type="button" className="control-icon" title="Import local media" aria-label="Import local media" onClick={() => {
          setMessage('')
          imports.current?.showModal()
          setImporting(true)
        }}><Upload size={18} /></button>
        <button type="button" className="control-icon" title={full ? 'Exit fullscreen' : 'Fullscreen'} aria-label={full ? 'Exit fullscreen' : 'Fullscreen'} onClick={() => void fullscreen()}>
          {full ? <Minimize size={18} /> : <Maximize size={18} />}
        </button>
      </div>
    </header>
    {selected.kind === 'catalog' ? <CatalogStage key={choice.version} track={selected.track} provider={picker} openOnSelect={selected.open} obscured={importing} />
      : <Studio key={choice.version} source={selected.source} lyrics={selected.lyrics} provider={picker} />}
    {message && <p className="app-status" role="status">{message}</p>}
    <dialog className="glass stage-modal" aria-label="Import local media" ref={imports} onClose={() => setImporting(false)}>
      <div className="modal-title"><h2>Import local media</h2><form method="dialog"><button className="control-icon" aria-label="Close"><X size={19} /></button></form></div>
      <form className="import-form" onSubmit={async event => {
        event.preventDefault()
        setMessage('')
        const form = new FormData(event.currentTarget)
        const song = form.get('media')
        const words = form.get('lyrics')
        if (!(song instanceof File) || !song.size) { setMessage('Choose an audio or video file.'); return }
        try {
          const text = words instanceof File && words.size ? await words.text() : String(form.get('paste') ?? '')
          const lyrics = parseLyrics(text)
          const source: MediaSource = { local: true, url: URL.createObjectURL(song), title: song.name.replace(/\.[^.]+$/, ''),
            artist: 'Local media', video: song.type.startsWith('video/') || /\.(mp4|m4v|webm|ogv|mov)$/i.test(song.name) }
          imports.current?.close()
          select({ kind: 'local', source, lyrics })
        } catch (error) { setMessage(error instanceof Error ? error.message : 'These lyrics could not be read.') }
      }}>
        <label className="file-label">Audio or video<input name="media" type="file" accept="audio/*,video/*,.m4a,.flac" required /></label>
        <label className="file-label">Lyrics file (optional)<input name="lyrics" type="file" accept=".lrc,.elrc,.ttml,.xml,.txt,text/plain" /></label>
        <label className="file-label">Or paste lyrics<textarea name="paste" rows={3} placeholder="[00:00.00] Your first lyric line" /></label>
        {message && <p role="alert">{message}</p>}
        <button className="pill-action" type="submit">Load local media</button>
      </form>
      <button type="button" className="text-action" onClick={() => { imports.current?.close(); select(originalDemo) }}>Try the original lyric example</button>
    </dialog>
  </main>
}
