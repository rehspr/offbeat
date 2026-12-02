import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Film, Headphones, Image, Text, X } from 'lucide-react'
import { providerById } from '../providers'
import { providerNames, type Track } from '../providers/shared'
import { loadYouTubeApi, type YouTubeControls } from '../providers/youtubePlayer'
import { findLyrics, lyricsEnabled, recordingConfidence } from '../services/discovery'
import { indexedPreview, indexedVideo, needed, stageArtwork } from '../services/indexedTracks'
import { PlayerDock } from './PlayerDock'
import { StageArtwork } from './StageArtwork'

export function CatalogStage({ track, provider, openOnSelect, obscured }: {
  track: Track; provider: ReactNode; openOnSelect: boolean; obscured: boolean
}) {
  const initialVideo = indexedVideo(track) ?? (track.embed ? track : undefined)
  const preview = indexedPreview(track)
  const [source, setSource] = useState(initialVideo)
  const [showVideo, setShowVideo] = useState(openOnSelect && Boolean(initialVideo))
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(track.duration ?? 0)
  const [volume, setVolume] = useState(.75)
  const [error, setError] = useState('')
  const volumeRef = useRef(volume)
  const host = useRef<HTMLDivElement>(null)
  const player = useRef<YouTubeControls>(null)
  const startOnReady = useRef(openOnSelect)
  const resumeAt = useRef(0)
  const wordsDialog = useRef<HTMLDialogElement>(null)
  const [words, setWords] = useState<Awaited<ReturnType<typeof findLyrics>>>()
  const [wordsStatus, setWordsStatus] = useState('')
  const visible = showVideo && Boolean(source?.embed)
  const embed = source?.embed
  const embedProvider = source?.provider
  const isYouTube = embedProvider === 'youtube'

  useEffect(() => {
    if (obscured && isYouTube) {
      startOnReady.current = false
      player.current?.pauseVideo()
    }
  }, [obscured, isYouTube])

  useEffect(() => {
    if (initialVideo || !providerById.youtube.capabilities.search || track.provider === 'youtube') return
    const controller = new AbortController()
    void providerById.youtube.search(track.artist + ' ' + track.title + ' official music video', controller.signal)
      .then(found => {
        if (controller.signal.aborted) return
        const matches = found.filter(item => item.embed && /\bofficial\b/i.test(item.title))
          .map(item => ({ item, score: recordingConfidence(track, item) }))
          .filter(item => item.score >= .83).sort((a, b) => b.score - a.score)
        if (matches[0]) setSource(matches[0].item)
      }).catch(() => undefined)
    return () => controller.abort()
  }, [initialVideo, track])

  useEffect(() => {
    if (!lyricsEnabled) return
    const controller = new AbortController()
    void findLyrics(track, controller.signal).then(result => {
      if (controller.signal.aborted) return
      setWords(result)
      setWordsStatus(result ? '' : 'No verified lyrics were found.')
    }).catch(() => { if (!controller.signal.aborted) setWordsStatus('The lyrics source is unavailable.') })
    return () => controller.abort()
  }, [track])

  useEffect(() => {
    if (!visible || !embed || !embedProvider || !host.current) return
    const mount = host.current
    const frame = document.createElement('iframe')
    const url = new URL(embed)
    if (isYouTube) {
      url.searchParams.set('enablejsapi', '1')
      url.searchParams.set('origin', location.origin)
      url.searchParams.set('playsinline', '1')
    }
    frame.title = track.title + ' — ' + providerNames[embedProvider]
    frame.src = url.href
    frame.referrerPolicy = 'strict-origin-when-cross-origin'
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'
    frame.allowFullscreen = true
    mount.append(frame)
    let active = true
    let observer: IntersectionObserver | undefined
    let readyTimer = 0
    if (isYouTube) {
      const unavailable = () => { if (active) setError('Use the video controls or open the track on YouTube.') }
      readyTimer = window.setTimeout(unavailable, 14000)
      void loadYouTubeApi().then(api => {
        if (!active) return
        player.current = new api.Player(frame, { events: {
          onReady: ({ target }) => {
            if (!active) return
            window.clearTimeout(readyTimer)
            setReady(true)
            target.setVolume(volumeRef.current * 100)
            if (resumeAt.current) target.seekTo(resumeAt.current, true)
            if (startOnReady.current) {
              observer = new IntersectionObserver(entries => {
                if (!active || !startOnReady.current || !entries.some(entry => entry.intersectionRatio > .5)) return
                observer?.disconnect()
                target.playVideo()
              }, { threshold: [.51] })
              observer.observe(frame)
            }
          },
          onStateChange: ({ data }) => { if (active) setPlaying(data === 1) },
          onError: () => {
            if (!active) return
            setPlaying(false)
            setReady(false)
            if (preview) {
              setSource(preview)
              setError('YouTube video unavailable. Play the Apple Music preview above.')
            } else {
              setShowVideo(false)
              setError('This video is unavailable here. Open the original track.')
            }
          },
        } })
      }).catch(unavailable)
    }
    return () => {
      active = false
      window.clearTimeout(readyTimer)
      observer?.disconnect()
      player.current?.destroy()
      player.current = null
      mount.replaceChildren()
    }
  }, [visible, embed, track.title, embedProvider, isYouTube, preview])

  useEffect(() => {
    if (!ready) return
    const timer = window.setInterval(() => {
      const entry = player.current
      if (!entry) return
      const position = entry.getCurrentTime()
      const full = entry.getDuration()
      if (Number.isFinite(position)) setTime(position)
      if (full > 0) setDuration(full)
    }, 250)
    return () => window.clearInterval(timer)
  }, [ready])

  function artworkOnly() {
    resumeAt.current = player.current?.getCurrentTime() ?? time
    player.current?.pauseVideo()
    setPlaying(false)
    setReady(false)
    setShowVideo(false)
    setError('')
  }

  function show(play: boolean) {
    setError('')
    startOnReady.current = play
    setShowVideo(true)
  }

  function toggle() {
    if (!visible) show(true)
    else if (playing) player.current?.pauseVideo()
    else if (ready) player.current?.playVideo()
  }

  const artworkImage = track.id === needed.id ? undefined : track.artwork
  function showPreview() {
    player.current?.pauseVideo()
    setReady(false)
    setPlaying(false)
    setSource(preview)
    show(false)
  }

  return <>
    <section className="media-stage" aria-label="Track visuals">
      {(!visible || !isYouTube) && <StageArtwork image={artworkImage} label={track.title} />}
      {visible && <div ref={host} className={'official-frame ' + (isYouTube ? 'official-video' : 'official-audio')}
        style={isYouTube && obscured ? { visibility: 'hidden' } : undefined} />}
    </section>
    <PlayerDock title={track.title} artist={track.artist} artwork={track.id === needed.id ? stageArtwork : track.artwork} provider={provider}
      time={time} duration={duration} playing={playing} toggle={embed && (!visible || (isYouTube && ready)) ? toggle : undefined}
      seek={ready ? value => { player.current?.seekTo(value, true); setTime(value) } : undefined}
      status={error} link={track.link} mixer={{
        volume, setVolume: ready ? value => { volumeRef.current = value; setVolume(value); player.current?.setVolume(value * 100) } : undefined,
        message: 'Bass, mids and treble are available for local files.',
      }}
      controls={<>{preview && isYouTube && <button type="button" className="control-icon" aria-label="Apple Music preview" title="Apple Music preview"
        onClick={showPreview}><Headphones size={18} /></button>}
        {embed && <button type="button" className="control-icon mode-button"
        aria-label={visible ? 'Show artwork' : isYouTube ? 'Show official video' : 'Show provider player'} title={visible ? 'Show artwork' : isYouTube ? 'Show official video' : 'Show provider player'}
        onClick={() => visible ? artworkOnly() : show(false)}>{visible ? <Image size={18} /> : <Film size={18} />}</button>}
        {lyricsEnabled && <button type="button" className="control-icon" title="Lyrics" aria-label="Lyrics" onClick={() => {
          if (visible) artworkOnly()
          wordsDialog.current?.showModal()
        }}><Text size={18} /></button>}</>} />
    {lyricsEnabled && <dialog ref={wordsDialog} className="glass stage-modal" aria-label="Lyrics">
      <div className="modal-title"><h2>Lyrics</h2><form method="dialog"><button className="control-icon" aria-label="Close"><X size={19} /></button></form></div>
      {words ? <><p>Source <a href={'https://lrclib.net/api/get/' + words.row.id} target="_blank" rel="noopener">LRCLIB</a></p>
        <p className="catalog-lyrics">{words.row.instrumental ? 'Instrumental' : words.row.plainLyrics ?? words.row.syncedLyrics}</p></>
        : <p role="status">{wordsStatus || 'Finding verified lyrics…'}</p>}
    </dialog>}
  </>
}
