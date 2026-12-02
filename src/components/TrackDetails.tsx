import { useEffect, useState } from 'react'
import { Disc3, ExternalLink } from 'lucide-react'
import { providers, providerById } from '../providers'
import { providerNames, type Track } from '../providers/shared'
import { edition, findLyrics, lyricsEnabled, recordingConfidence } from '../services/discovery'

export function TrackDetails({ track, select }: { track: Track; select: (track: Track) => void }) {
  const [sources, setSources] = useState<Track[]>([])
  const [video, setVideo] = useState<Track>()
  const [lyric, setLyric] = useState<Awaited<ReturnType<typeof findLyrics>>>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [searched, setSearched] = useState(false)
  const [request, setRequest] = useState<AbortController>()
  const [lyricsStatus, setLyricsStatus] = useState<'idle' | 'searching' | 'missing' | 'ready' | 'error'>('idle')
  useEffect(() => () => request?.abort(), [request])
  useEffect(() => {
    if (!lyricsEnabled) return
    const controller = new AbortController()
    setLyricsStatus('searching')
    void findLyrics(track, controller.signal).then(result => {
      if (controller.signal.aborted) return
      setLyric(result)
      setLyricsStatus(result ? 'ready' : 'missing')
    }).catch(() => { if (!controller.signal.aborted) setLyricsStatus('error') })
    return () => controller.abort()
  }, [track])

  async function match() {
    request?.abort()
    const controller = new AbortController()
    setRequest(controller)
    setBusy(true)
    setError('')
    const configured = providers.filter(provider => provider.capabilities.search && provider.id !== track.provider)
    const finds = await Promise.allSettled(configured.map(provider => provider.search(track.artist + ' ' + track.title, controller.signal)))
    if (controller.signal.aborted) return
    const matches = finds.flatMap(result => result.status === 'fulfilled' ? result.value : [])
      .map(candidate => ({ candidate, score: recordingConfidence(track, candidate) }))
      .filter(({ score, candidate }) => score >= 0.52 && !/\b(cover|reaction)\b/i.test(candidate.title))
      .sort((a, b) => b.score - a.score).map(({ candidate }) => candidate)
    setSources(matches)
    if (finds.some(result => result.status === 'rejected')) setError('Some sources were unavailable.')
    setSearched(true)
    setBusy(false)
  }

  return <article className="track-detail">
    <div className="track-heading">
      {track.artwork ? <img src={track.artwork} alt="" /> : <div className="track-icon"><Disc3 /></div>}
      <div><span className="mono">{providerNames[track.provider]}</span><h2>{track.title}</h2>
        <p>{[track.artist, track.album, track.release?.slice(0, 4)].filter(Boolean).join(' · ')}</p>
        {edition(track) && <p className="mono">{edition(track)}</p>}
      </div>
    </div>
    <div className="actions">
      {track.link && <a className="secondary" href={track.link} target="_blank" rel="noreferrer">Open provider <ExternalLink size={15} /></a>}
      {track.embed && <button className="secondary" type="button" onClick={() => setVideo(video ? undefined : track)}>{video ? 'Close player' : 'Open player'}</button>}
      {providers.some(p => p.id !== track.provider && p.capabilities.search) &&
        <button className="secondary" type="button" onClick={() => void match()} disabled={busy}>{busy ? 'Finding sources…' : 'Find matching sources'}</button>}
    </div>
    {video?.embed && <iframe className={video.provider === 'youtube' ? 'video-embed' : 'audio-embed'}
      src={video.embed} title={video.title + ' official player'} allow="encrypted-media; picture-in-picture; fullscreen"
      referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />}
    {error && <p role="status">{error}</p>}
    {searched && !sources.length && <p>No matching recordings found.</p>}
    {sources.length > 0 && <ul className="matches">{sources.map(candidate => <li key={candidate.provider + candidate.externalId}>
      <div>{candidate.title}<small>{providerNames[candidate.provider]} · {Math.round(recordingConfidence(track, candidate) * 100)}% confidence</small></div>
      {candidate.embed && <button className="quiet" type="button" onClick={() => setVideo(candidate)}>Play</button>}
      <button className="quiet" type="button" onClick={() => select(candidate)}>Use match</button>
    </li>)}</ul>}
    {lyric && <details className="words"><summary>
      {lyric.row.instrumental ? 'Instrumental' : lyric.row.syncedLyrics ? 'Timed lyrics' : 'Plain lyrics'} · {Math.round(lyric.confidence * 100)}% confidence
    </summary><p>Source <a href={'https://lrclib.net/api/get/' + lyric.row.id} target="_blank" rel="noreferrer">LRCLIB</a></p>
      <pre>{lyric.row.plainLyrics ?? lyric.row.syncedLyrics}</pre></details>}
    {lyricsStatus === 'searching' && <p role="status">Looking for verified lyrics…</p>}
    {lyricsStatus === 'missing' && <p>No verified lyrics found. Import lyrics in the local studio.</p>}
    {lyricsStatus === 'error' && <p role="status">The lyrics source is unavailable.</p>}
    {!lyricsEnabled && <p className="muted">Use the local studio to visualize media and lyrics you have permission to use.</p>}
    {providerById[track.provider].capabilities.metadata && <a className="quiet" href={'https://genius.com/search?q=' + encodeURIComponent(track.title + ' ' + track.artist)}
      target="_blank" rel="noreferrer">Find lyrics on Genius <ExternalLink size={14} /></a>}
  </article>
}
