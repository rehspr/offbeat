import { useEffect, useState, type ReactNode } from 'react'
import { FileAudio, Text } from 'lucide-react'
import type { Track } from '../providers/shared'
import { findLyrics, lyricsEnabled } from '../services/discovery'
import { PlayerDock } from './PlayerDock'
import { StageArtwork } from './StageArtwork'
import { VisualField, type MotionMode } from './VisualField'

export function CatalogStage({ track, provider, mode, importTrack }: {
  track: Track; provider: ReactNode; mode: MotionMode; importTrack: () => void
}) {
  const [read, setRead] = useState(false)
  const [words, setWords] = useState<Awaited<ReturnType<typeof findLyrics>>>()
  const [wordsStatus, setWordsStatus] = useState('')

  useEffect(() => {
    if (!read || !lyricsEnabled) return
    const controller = new AbortController()
    void findLyrics(track, controller.signal).then(result => {
      if (controller.signal.aborted) return
      setWords(result)
      setWordsStatus(result ? '' : 'No verified lyrics were found.')
    }).catch(() => { if (!controller.signal.aborted) setWordsStatus('The lyrics source is unavailable.') })
    return () => controller.abort()
  }, [read, track])

  return <>
    <section className="media-stage catalog-stage" aria-label="Track visuals">
      <VisualField mode={mode}><StageArtwork image={track.artwork} /></VisualField>
      {read && <div className="catalog-words">
        {words ? <>
          <p className="catalog-lyrics">{words.row.instrumental ? 'Instrumental' : words.row.plainLyrics ?? words.row.syncedLyrics}</p>
          <a href={'https://lrclib.net/api/get/' + words.row.id} target="_blank" rel="noopener">LRCLIB</a>
        </> : <p role="status">{wordsStatus || 'Finding verified lyrics…'}</p>}
      </div>}
    </section>
    <PlayerDock title={track.title} artist={track.artist} artwork={track.artwork} provider={provider}
      time={0} duration={track.duration ?? 0} playing={false} link={track.link} loadMedia={importTrack}
      mixer={{ message: 'Load audio or video to use EQ here.', extra: <button className="text-action" type="button" onClick={importTrack}>Load media</button> }}
      controls={<>
        {lyricsEnabled && <button type="button" className="control-icon" title="Lyrics" aria-label="Lyrics" aria-pressed={read}
          onClick={() => setRead(!read)}><Text size={18} /></button>}
        <button type="button" className="control-icon" aria-label="Load media for track" title="Load media for track"
          onClick={importTrack}><FileAudio size={18} /></button>
      </>} />
  </>
}
