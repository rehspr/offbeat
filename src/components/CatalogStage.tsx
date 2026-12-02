import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Text } from 'lucide-react'
import type { Track } from '../providers/shared'
import { resolveAudiusAudio } from '../providers/audius'
import { findLyricRecord, loadLyricRecord, lyricsEnabled } from '../services/discovery'
import { indexedAppleMatch, indexedYouTubeMatch } from '../services/indexedTracks'
import { freeTracks, type FreeTrack } from '../services/freeLibrary'
import { parseLyrics } from '../engine/lyrics'
import { clock, PlayerDock } from './PlayerDock'
import { StageArtwork } from './StageArtwork'
import { Studio } from './Studio'
import { VisualField, type MotionMode } from './VisualField'
import { useVideoStage } from './useVideoStage'

type LyricLookup = Awaited<ReturnType<typeof findLyricRecord>>

export function CatalogStage({ track, provider, mode, blocked, onSelectFree }: {
  track: Track; provider: ReactNode; mode: MotionMode; blocked: boolean; onSelectFree: (track: FreeTrack) => void
}) {
  const [showFree, setShowFree] = useState(false)
  const [read, setRead] = useState(lyricsEnabled)
  const [match, setMatch] = useState<LyricLookup>()
  const [words, setWords] = useState<Awaited<ReturnType<typeof loadLyricRecord>>>()
  const [status, setStatus] = useState('Finding lyrics…')
  const nativeAudio = track.provider === 'audius' && track.playable
  const apple = indexedAppleMatch(track)
  const video = track.provider === 'youtube' ? track : indexedYouTubeMatch(track)
  const videoId = video?.embed && /^[\w-]{11}$/.test(video.externalId) ? video.externalId : undefined
  const player = useVideoStage(videoId, track.title, blocked)
  const appleLyrics = track.provider === 'apple' ? track.link : apple?.link
  const lyricRecord = match && 'https://lrclib.net/api/get/' + match.row.id
  const lyrics = useMemo(() => parseLyrics(words?.instrumental ? '[Instrumental]' :
    words?.syncedLyrics || words?.plainLyrics || ''), [words])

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

  const lyricLinks = <div className="catalog-links" aria-live="polite">
    <span>{status}</span>
    {appleLyrics && <a href={appleLyrics} target="_blank" rel="noopener">Lyrics on Apple Music</a>}
    {lyricRecord && <a href={lyricRecord} target="_blank" rel="noopener">LRCLIB</a>}
  </div>

  if (nativeAudio) {
    return <Studio lyrics={lyrics} provider={provider} mode={mode} related={lyricLinks} source={{
      title: track.title, artist: track.artist, artwork: track.artwork, link: track.link, credit: 'Audius',
      resolveUrl: signal => resolveAudiusAudio(track.externalId, signal),
    }} />
  }

  return <>
    <section className="media-stage catalog-stage" aria-label="Track visuals">
      {player.active ? <div className="youtube-surface" ref={player.container} />
        : <VisualField mode={mode}><StageArtwork image={track.artwork} /></VisualField>}
      {!player.active && read && words && <div className="catalog-words">
        <p className="catalog-lyrics">{words.instrumental ? 'Instrumental' : lyrics.plain}</p>
        <a href={'https://lrclib.net/api/get/' + words.id} target="_blank" rel="noopener">LRCLIB</a>
      </div>}
    </section>
    <PlayerDock title={track.title} artist={track.artist} artwork={track.artwork} provider={provider}
      time={player.time} duration={player.duration || track.duration || 0} playing={player.playing}
      toggle={player.active ? player.toggle : undefined} seek={player.ready && player.duration ? player.seek : undefined}
      status={player.status || (!player.active ? videoId
        ? 'Artwork mode. This track is available as a video.'
        : 'Full playback is unavailable for this track in Offbeat.' : undefined)}
      mixer={{ volume: player.volume, setVolume: player.active ? player.adjust : undefined,
        message: 'Five-band EQ is available for native audio and video.' }}
      related={<>
        {lyricLinks}
        {!player.active && <div className="catalog-actions">
          <button type="button" className="text-action" aria-expanded={showFree} onClick={() => setShowFree(!showFree)}>Free full tracks</button>
          {showFree && <ul className="free-track-list" aria-label="Free full tracks">{freeTracks.map(item => <li key={item.id}>
            <button type="button" onClick={() => onSelectFree(item)}><strong>{item.title}</strong><span>{clock(item.seconds)}</span></button>
          </li>)}</ul>}
        </div>}
      </>}
      controls={player.active ? <button type="button" className="text-action stage-return" onClick={player.artwork}>Artwork</button>
        : <>
          {videoId && <button type="button" className="text-action stage-return" onClick={player.toggle}>Watch video</button>}
          {words && <button type="button" className="control-icon" title="Lyrics" aria-label="Lyrics" aria-pressed={read}
            onClick={() => setRead(!read)}><Text size={18} /></button>}
        </>} />
  </>
}
