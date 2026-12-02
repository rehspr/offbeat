import { useEffect, useState, type ReactNode } from 'react'
import { ExternalLink, Text } from 'lucide-react'
import { providerNames, type Track } from '../providers/shared'
import { findLyricRecord, loadLyricRecord, lyricsEnabled } from '../services/discovery'
import { indexedAppleMatch, indexedYouTubeMatch } from '../services/indexedTracks'
import { freeTracks, type FreeTrack } from '../services/freeLibrary'
import { parseLyrics } from '../engine/lyrics'
import { clock, PlayerDock } from './PlayerDock'
import { StageArtwork } from './StageArtwork'
import { VisualField, type MotionMode } from './VisualField'

type LyricLookup = Awaited<ReturnType<typeof findLyricRecord>>

export function CatalogStage({ track, provider, mode, onSelectFree }: {
  track: Track; provider: ReactNode; mode: MotionMode; onSelectFree: (track: FreeTrack) => void
}) {
  const [showFree, setShowFree] = useState(false)
  const [read, setRead] = useState(lyricsEnabled)
  const [match, setMatch] = useState<LyricLookup>()
  const [words, setWords] = useState<Awaited<ReturnType<typeof loadLyricRecord>>>()
  const [status, setStatus] = useState('Finding lyrics…')
  const apple = indexedAppleMatch(track)
  const video = indexedYouTubeMatch(track) ?? (track.provider === 'youtube' ? track : undefined)
  const providerUrl = video?.link ?? track.link
  const providerName = video ? 'YouTube' : providerNames[track.provider]
  const appleLyrics = track.provider === 'apple' ? track.link : apple?.link
  const link = appleLyrics ?? (match && 'https://lrclib.net/api/get/' + match.row.id)
  const lyricLabel = appleLyrics ? 'Lyrics on Apple Music' : 'Open LRCLIB record'
  const lyricText = words?.plainLyrics ?? (words?.syncedLyrics && parseLyrics(words.syncedLyrics).plain)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function lookup() {
      try {
        const result = await findLyricRecord(track, signal)
        if (signal.aborted) return
        setMatch(result)
        if (!result) {
          setStatus('No lyrics match found')
          return
        }
        setStatus(result.row.instrumental ? 'Instrumental' : result.row.hasSyncedLyrics ? 'Timed lyrics found' : 'Lyrics found')
        if (lyricsEnabled) {
          const record = await loadLyricRecord(result.row.id, signal)
          if (!signal.aborted) setWords(record)
        }
      } catch {
        if (!signal.aborted) setStatus('Lyrics lookup unavailable')
      }
    }
    void lookup()
    return () => controller.abort()
  }, [track])

  const panel = <div className="catalog-actions">
    {providerUrl && <a href={providerUrl} target="_blank" rel="noopener" className="pill-action">
      {video ? 'Watch on YouTube' : 'Open on ' + providerName} <ExternalLink size={14} aria-hidden="true" />
    </a>}
    <button type="button" className="text-action" aria-expanded={showFree} onClick={() => setShowFree(!showFree)}>Free full tracks</button>
    {showFree && <ul className="free-track-list" aria-label="Free full tracks">{freeTracks.map(item => <li key={item.id}>
      <button type="button" onClick={() => onSelectFree(item)}><strong>{item.title}</strong><span>{clock(item.seconds)}</span></button>
    </li>)}</ul>}
  </div>

  return <>
    <section className="media-stage catalog-stage" aria-label="Track visuals">
      <VisualField mode={mode}><StageArtwork image={track.artwork} /></VisualField>
      {read && words && <div className="catalog-words">
        <p className="catalog-lyrics">{words.instrumental ? 'Instrumental' : lyricText}</p>
        <a href={'https://lrclib.net/api/get/' + words.id} target="_blank" rel="noopener">LRCLIB</a>
      </div>}
    </section>
    <PlayerDock title={track.title} artist={track.artist} artwork={track.artwork} provider={provider}
      time={0} duration={track.duration ?? 0} playing={false} link={track.link}
      panel={panel} mixer={{ message: 'EQ is available for tracks that play directly in Offbeat.' }}
      related={<div className="catalog-links" aria-live="polite">
        <span>{status}</span>
        {link && <a href={link} target="_blank" rel="noopener">{lyricLabel} <ExternalLink size={12} aria-hidden="true" /></a>}
      </div>}
      controls={words && <button type="button" className="control-icon" title="Lyrics" aria-label="Lyrics" aria-pressed={read}
        onClick={() => setRead(!read)}><Text size={18} /></button>} />
  </>
}
