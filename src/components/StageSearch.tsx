import { useEffect, useRef, useState } from 'react'
import { Disc3, Play, Search, X } from 'lucide-react'
import { providerById, providers } from '../providers'
import { audius } from '../providers/audius'
import { connectSpotify } from '../providers/spotify'
import { youtubeId } from '../providers/youtube'
import { providerNames, type Track } from '../providers/shared'
import { rank } from '../services/discovery'
import { searchIndex } from '../services/indexedTracks'
import { findFreeTracks, type FreeTrack } from '../services/freeLibrary'

export type ProviderChoice = keyof typeof providerById | 'all'
const allSources = [...providers, audius]
const searchKey = 'offbeat:last-search'
function savedQuery() {
  try { return sessionStorage.getItem(searchKey) ?? '' } catch { return '' }
}

export function StageSearch({ provider, connected, message, onSelect, onSelectFree }: {
  provider: ProviderChoice; connected: boolean; message: string; onSelect: (track: Track) => void
  onSelectFree: (track: FreeTrack) => void
}) {
  const [query, setQuery] = useState(savedQuery)
  const [open, setOpen] = useState(false)
  const [response, setResponse] = useState<{ key: string; tracks: Track[]; pending: boolean; error?: string }>()
  const [authError, setAuthError] = useState('')
  const shell = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const key = provider + ':' + query.trim()
  const active = provider === 'all' ? undefined : providerById[provider]
  const directVideo = (provider === 'all' || provider === 'youtube') && Boolean(youtubeId(query.trim()))
  const canSearch = directVideo || (active ? [active] : allSources).some(item => item.capabilities.search && (item.id !== 'spotify' || connected))
  const indexed = searchIndex(query, provider)
  const remote = response?.key === key ? response : undefined
  const results = rank(query.trim(), [...indexed, ...(remote?.tracks ?? [])].filter((item, index, items) =>
    items.findIndex(other => other.provider === item.provider && other.externalId === item.externalId) === index)).slice(0, 12)
  const pending = open && canSearch && query.trim().length >= 2 && (!remote || remote.pending)
  const free = provider === 'all' ? findFreeTracks(query) : []

  useEffect(() => {
    if (!open || query.trim().length < 2 || !canSearch) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      const targets = (active ? [active] : allSources).filter(item => directVideo ? item.id === 'youtube'
        : item.capabilities.search && (item.id !== 'spotify' || connected))
      let remaining = targets.length
      const collected: Track[] = []
      let failure: string | undefined
      targets.forEach(async item => {
        try { collected.push(...await item.search(query.trim(), controller.signal)) }
        catch (error) { failure ??= active && error instanceof Error ? error.message : 'Some sources are unavailable.' }
        remaining--
        if (!controller.signal.aborted) setResponse({ key, tracks: [...collected], pending: remaining > 0, error: failure })
      })
    }, 280)
    return () => { controller.abort(); clearTimeout(timer) }
  }, [open, query, key, active, connected, canSearch, directVideo])

  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent) => {
      if (!shell.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])

  function change(value: string) {
    setQuery(value)
    setOpen(true)
    try { sessionStorage.setItem(searchKey, value) } catch { /* Search still works without storage. */ }
  }

  function choose(item: Track | FreeTrack) {
    setOpen(false)
    input.current?.blur()
    if ('provider' in item) onSelect(item)
    else onSelectFree(item)
  }

  return <div className="stage-search" ref={shell} data-expanded={open} onBlur={event => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }} onKeyDown={event => {
    if (event.key === 'Escape') { setOpen(false); input.current?.focus(); setOpen(false) }
  }}>
    <form className="glass spotlight" role="search" onSubmit={event => {
      event.preventDefault()
      const first = free[0] ?? results[0]
      if (open && first) choose(first)
      else setOpen(true)
    }}>
      <Search size={19} aria-hidden="true" />
      <input ref={input} type="search" aria-label="Search music" aria-controls="song-results" aria-expanded={open}
        placeholder="Search music or paste a YouTube link" value={query} onFocus={() => setOpen(true)}
        onChange={event => change(event.target.value)} onKeyDown={event => {
          if (event.key === 'ArrowDown' && (results.length || free.length)) {
            event.preventDefault()
            shell.current?.querySelector<HTMLButtonElement>('.song-result')?.focus()
          }
        }} />
      {query && <button type="button" className="clear-search" aria-label="Clear search" onClick={() => { change(''); input.current?.focus() }}><X size={17} /></button>}
    </form>
    <div id="song-results" className="glass song-results" inert={!open} aria-hidden={!open}>
      {free.length > 0 && <ul aria-label="Free full tracks">{free.map(item => <li key={item.id}>
        <button type="button" className="song-result" onClick={() => choose(item)}>
          <span className="result-cover"><Disc3 size={18} /></span>
          <span><strong>{item.title}</strong><small>{item.artist}</small></span>
          <span className="search-source">Free full track</span><Play size={15} aria-hidden="true" />
        </button>
      </li>)}</ul>}
      {results.length > 0 && <ul aria-label="Tracks">{results.map(item => <li key={item.provider + ':' + item.externalId}>
        <button type="button" className="song-result" onClick={() => choose(item)}>
          <span className="result-cover">{item.artwork ? <img src={item.artwork} alt="" loading="lazy" /> : <Disc3 size={18} />}</span>
          <span><strong>{item.title}</strong><small>{item.artist}</small></span>
          <span className="search-source">{providerNames[item.provider]}{item.playable && ' · Full track'}</span><Play size={15} aria-hidden="true" />
        </button>
      </li>)}</ul>}
      <div className="search-feedback" role="status">
        {pending && <p>Searching {active ? providerNames[active.id] : 'providers'}…</p>}
        {remote?.error && <p>{remote.error}</p>}
        {!pending && !results.length && !free.length && <p>{canSearch ? query.trim().length >= 2 ? 'No tracks found.' : 'Type a song or artist to search.' : active?.requirements ?? 'Set up a provider to search beyond the built-in tracks.'}</p>}
        {provider === 'spotify' && active?.capabilities.auth && !connected &&
          <button type="button" className="text-action" onClick={() => void connectSpotify().catch(() => setAuthError('Spotify could not connect.'))}>Connect Spotify</button>}
        {(message || authError) && <p>{authError || message}</p>}
      </div>
    </div>
  </div>
}
