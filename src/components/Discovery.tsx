import { useEffect, useRef, useState } from 'react'
import { AudioLines, ChevronRight, Disc3, FileAudio, Headphones, Music2, Play, Search } from 'lucide-react'
import { providerById, providers } from '../providers'
import { connectSpotify } from '../providers/spotify'
import { providerNames, safeUrl, type ProviderId, type Track } from '../providers/shared'
import { edition, rank } from '../services/discovery'
import { demoArtist, demoTitle } from '../engine/demo'
import { clock } from './Studio'
import { TrackDetails } from './TrackDetails'

type Choice = ProviderId | 'all'
const icons = { spotify: AudioLines, apple: Music2, youtube: Play, soundcloud: Headphones, all: Disc3 }
const historyKey = 'offbeat:recent'
function history(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(historyKey) || '[]')
    return Array.isArray(saved) ? saved.filter((item): item is string => typeof item === 'string').slice(0, 5) : []
  } catch { return [] }
}
function geniusQuery(query: string) {
  const link = safeUrl(query, ['genius.com'])
  if (!link) return query
  return decodeURIComponent(new URL(link).pathname.split('/').at(-1) ?? '').replace(/-lyrics$/i, '').replaceAll('-', ' ')
}
const trackKey = (track: Track) => track.provider + ':' + track.externalId

export function Discovery({ openDemo, openLocal, connected, authMessage }: {
  openDemo: () => void; openLocal: () => void; connected: boolean; authMessage: string
}) {
  const [provider, setProvider] = useState<Choice>('spotify')
  const [query, setQuery] = useState('')
  const [rows, setRows] = useState<Track[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [finished, setFinished] = useState(false)
  const [recent, setRecent] = useState(history)
  const [selected, setSelected] = useState<Track>()
  const [searchTick, setSearchTick] = useState(0)
  const active = provider === 'all' ? undefined : providerById[provider]
  const details = useRef<HTMLDialogElement>(null)
  const enabled = providers.some(p => p.capabilities.search && (p.id !== 'spotify' || connected))
  const available = active ? active.capabilities.search && (provider !== 'spotify' || connected) : enabled

  useEffect(() => {
    const raw = query.trim()
    if (!available || raw.length < 2) return
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setLoading(true)
      setError('')
      setFinished(false)
      try {
        const q = geniusQuery(raw)
        const targets = active ? [active] : providers.filter(p => p.capabilities.search && (p.id !== 'spotify' || connected))
        const responses = await Promise.allSettled(targets.map(p => p.search(q, controller.signal)))
        if (controller.signal.aborted) return
        setRows(rank(q, responses.flatMap(row => row.status === 'fulfilled' ? row.value : [])))
        const failures = responses.filter(result => result.status === 'rejected')
        if (failures.length) setError(failures.length === 1 && failures[0].reason instanceof Error
          ? failures[0].reason.message : 'Some providers could not be reached.')
        setFinished(true)
      } catch (error) {
        if (controller.signal.aborted) return
        setError(error instanceof Error ? error.message : 'Search could not complete.')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, searchTick ? 260 : 350)
    return () => { controller.abort(); clearTimeout(timer) }
  }, [query, active, available, connected, searchTick])

  function resetResults() { setRows([]); setLoading(false); setFinished(false); setError('') }
  function enter(value: string) {
    resetResults()
    setQuery(value)
  }
  function remember(value: string) {
    const next = [value, ...recent.filter(item => item !== value)].slice(0, 5)
    setRecent(next)
    try { localStorage.setItem(historyKey, JSON.stringify(next)) } catch { /* The session history still works. */ }
  }
  function show(track: Track) {
    remember(query.trim())
    setSelected(track)
    details.current?.showModal()
  }

  return <div className="discovery">
    <header className="shell-header">
      <a href="#/" className="brand" aria-label="Offbeat discovery"><span className="brand-mark" aria-hidden="true">//</span>offbeat<span>.</span></a>
      <nav aria-label="Main navigation"><span className="nav-active">Discover</span>
        <button className="secondary" type="button" onClick={openLocal}><FileAudio size={17} /> Local studio</button></nav>
    </header>
    <main className="shell">
      <section className="search-section" aria-labelledby="discover-title">
        <div className="section-index"><span /> MUSIC SEARCH</div>
        <h1 id="discover-title">Find a track<span>.</span></h1>
        <form className="search" role="search" onSubmit={event => {
          event.preventDefault()
          if (query.trim().length > 1) { remember(query.trim()); setSearchTick(searchTick + 1) }
        }}>
          <Search size={23} aria-hidden="true" />
          <input type="search" aria-label="Search music" placeholder="Track, artist, or a provider link" value={query}
            onChange={e => enter(e.target.value)} />
          <button type="submit">Search</button>
        </form>
        <div className="provider-row" aria-label="Music provider">
          {(['spotify', 'apple', 'youtube', 'soundcloud', 'all'] as const).map(id => {
            const Icon = icons[id]
            return <button type="button" key={id} className="provider" aria-pressed={provider === id}
              onClick={() => { if (provider !== id) { resetResults(); setProvider(id) } }}><Icon size={17} aria-hidden="true" />{id === 'all' ? 'All sources' : providerNames[id]}</button>
          })}
        </div>
        <div className="search-state" aria-live="polite">
          {!available && <p><span className="state-dot" />{active?.requirements ?? 'Configure a provider to search across sources.'}
            {provider === 'spotify' && active?.capabilities.auth && <button className="text-button" type="button"
              onClick={() => void connectSpotify().catch(() => setError('Spotify authorization could not start.'))}>Connect Spotify</button>}</p>}
          {authMessage && <p>{authMessage}</p>}
          {loading && <p>Searching…</p>}
          {error && <p>{error}</p>}
          {finished && !rows.length && !error && <p>No tracks found.</p>}
          {!loading && rows.length > 0 && <ul className="results">{rows.map(row => <li key={trackKey(row)}>
            <button type="button" onClick={() => show(row)}>
              {row.artwork ? <img src={row.artwork} alt="" loading="lazy" /> : <span className="track-icon"><Disc3 size={20} /></span>}
              <span className="result-title"><strong>{row.title}</strong><small>{[row.artist, row.album, edition(row)].filter(Boolean).join(' · ')}</small></span>
              <span className="result-provider">{providerNames[row.provider]}</span><span className="mono">{row.duration ? clock(row.duration) : '—'}</span>
              <ChevronRight size={16} />
            </button>
          </li>)}</ul>}
        </div>
        {recent.length > 0 && <div className="recent"><span>Recent</span>{recent.map(item => <button key={item} type="button" onClick={() => enter(item)}>{item}</button>)}</div>}
      </section>
      <section className="listening" aria-labelledby="demo-heading">
        <div className="listening-header"><h2 id="demo-heading">From the studio</h2><button className="quiet" type="button" onClick={openLocal}>Import your own track <ChevronRight size={16} /></button></div>
        <div className="demo">
          <div className="sleeve" aria-hidden="true"><div className="sleeve-print"><span>SIGNAL</span><i>/</i><span>NOISE</span></div><div className="sleeve-grid" /></div>
          <div className="demo-track">
            <div className="mono demo-kicker"><AudioLines size={17} /> ORIGINAL DEMO</div>
            <h3>{demoTitle}</h3>
            <p>{demoArtist} <span>·</span> 0:40</p>
            <button type="button" className="primary" onClick={openDemo}><Play size={17} fill="currentColor" /> Open visualizer</button>
          </div>
        </div>
      </section>
    </main>
    <footer className="shell-footer"><span>OFFBEAT STUDIO</span><a href="https://github.com/rehspr/offbeat" target="_blank" rel="noreferrer">Source on GitHub</a></footer>
    <dialog className="modal detail-modal" ref={details} onClose={() => setSelected(undefined)}>
      <div className="modal-head"><h2>Track details</h2><form method="dialog"><button className="quiet">Close</button></form></div>
      {selected && <TrackDetails key={trackKey(selected)} track={selected} select={setSelected} />}
    </dialog>
  </div>
}
