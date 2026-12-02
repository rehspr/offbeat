import { useEffect, useState, type ReactNode } from 'react'
import { ExternalLink, Text, X } from 'lucide-react'
import { applePlayer } from '../providers/apple'
import { providerNames, safeUrl, type Track } from '../providers/shared'
import { findLyricRecord, loadLyricRecord, lyricsEnabled } from '../services/discovery'
import { indexedAppleMatch } from '../services/indexedTracks'
import { parseLyrics } from '../engine/lyrics'
import { PlayerDock } from './PlayerDock'
import { StageArtwork } from './StageArtwork'
import { VisualField, type MotionMode } from './VisualField'

function playback(track: Track) {
  if (track.provider === 'apple') return safeUrl(track.embed ?? applePlayer(track.externalId), ['embed.music.apple.com'])
  if (track.provider === 'spotify' && /^[a-zA-Z0-9]{22}$/.test(track.externalId)) {
    return 'https://open.spotify.com/embed/track/' + track.externalId
  }
  if (track.provider === 'soundcloud') return safeUrl(track.embed, ['w.soundcloud.com'])
}

type LyricLookup = Awaited<ReturnType<typeof findLyricRecord>>

export function CatalogStage({ track, provider, mode }: { track: Track; provider: ReactNode; mode: MotionMode }) {
  const [playerOpen, setPlayerOpen] = useState(false)
  const [read, setRead] = useState(lyricsEnabled)
  const [match, setMatch] = useState<LyricLookup>()
  const [words, setWords] = useState<Awaited<ReturnType<typeof loadLyricRecord>>>()
  const [status, setStatus] = useState('Finding lyrics…')
  const apple = indexedAppleMatch(track)
  const source = playback(track) ? track : apple
  const embed = source && playback(source)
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

  const panel = playerOpen && embed && source ? <div className="catalog-player">
    <div className="catalog-player-bar">
      <span>{providerNames[source.provider]}</span>
      {source.provider === 'apple' && <small>30-sec preview · sign in for full playback</small>}
      <button className="control-icon" type="button" aria-label="Close provider player" title="Close provider player" onClick={() => setPlayerOpen(false)}>
        <X size={17} />
      </button>
    </div>
    <iframe title={providerNames[source.provider] + ' player for ' + track.title} src={embed}
      className={'catalog-frame catalog-frame-' + source.provider}
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
  </div> : undefined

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
      toggle={embed ? () => setPlayerOpen(true) : track.link ? () => window.open(track.link, '_blank', 'noopener') : undefined}
      panel={panel} mixer={{ message: 'Use the music provider’s audio controls for streamed tracks.' }}
      related={<div className="catalog-links" aria-live="polite">
        <span>{status}</span>
        {link && <a href={link} target="_blank" rel="noopener">{lyricLabel} <ExternalLink size={12} aria-hidden="true" /></a>}
      </div>}
      controls={words && <button type="button" className="control-icon" title="Lyrics" aria-label="Lyrics" aria-pressed={read}
        onClick={() => setRead(!read)}><Text size={18} /></button>} />
  </>
}
