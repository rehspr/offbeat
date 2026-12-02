import { useEffect, useRef, useState } from 'react'
import { loadYouTubePlayer, type YouTubePlayback } from '../providers/youtubePlayer'

export function useVideoStage(id: string | undefined, title: string, blocked: boolean) {
  const [open, setOpen] = useState(false)
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(1)
  const [status, setStatus] = useState('')
  const container = useRef<HTMLDivElement>(null)
  const player = useRef<YouTubePlayback>(null)
  const volumeRef = useRef(1)
  const resume = useRef(0)
  const playRequested = useRef(false)
  const onScreen = useRef(false)
  const active = Boolean(id && open && !blocked)

  useEffect(() => {
    const host = container.current
    if (!active || !id || !host) return
    const url = new URL('https://www.youtube-nocookie.com/embed/' + id)
    url.search = new URLSearchParams({ origin: location.origin, enablejsapi: '1', playsinline: '1', controls: '0', rel: '0' }).toString()
    const frame = document.createElement('iframe')
    frame.title = title + ' — YouTube video'
    frame.src = url.href
    frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture'
    frame.allowFullscreen = true
    frame.referrerPolicy = 'strict-origin-when-cross-origin'
    host.append(frame)

    let mounted = true
    let connected = false
    let instance: YouTubePlayback | undefined
    const maybePlay = () => {
      if (connected && onScreen.current && playRequested.current) {
        playRequested.current = false
        instance?.playVideo()
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      onScreen.current = entry.intersectionRatio >= .51
      maybePlay()
    }, { threshold: [.51] })
    observer.observe(frame)

    const sample = () => {
      if (!mounted || !connected || !instance) return
      const elapsed = instance.getCurrentTime()
      const total = instance.getDuration()
      if (Number.isFinite(elapsed)) {
        resume.current = elapsed
        setTime(elapsed)
      }
      if (total > 0) setDuration(total)
    }
    const timer = window.setInterval(sample, 250)
    const fail = (message: string) => {
      if (!mounted) return
      setOpen(false)
      setReady(false)
      setPlaying(false)
      setStatus(message)
    }
    const retryMessage = 'The video controls could not connect. Press Play to retry.'
    const messageTimer = window.setTimeout(() => { if (!connected) fail(retryMessage) }, 12000)

    void loadYouTubePlayer().then(api => {
      if (!mounted) return
      instance = new api.Player(frame, { events: {
        onReady: ({ target }) => {
          if (!mounted) return
          instance = target
          connected = true
          player.current = target
          setReady(true)
          setStatus('')
          target.setVolume(volumeRef.current * 100)
          if (resume.current > 0) target.seekTo(resume.current, true)
          sample()
          maybePlay()
        },
        onStateChange: ({ data }) => {
          if (!mounted) return
          if (data !== 3) setPlaying(data === 1)
          if (data === 1) setStatus('')
          sample()
        },
        onAutoplayBlocked: () => { if (mounted) setStatus('Press Play again to start the video.') },
        onError: ({ data }) => fail([100, 101, 150].includes(data) ? 'This video is unavailable for playback on Offbeat.' : 'The video could not start.'),
      } })
    }).catch(() => fail(retryMessage))

    return () => {
      mounted = false
      connected = false
      window.clearInterval(timer)
      window.clearTimeout(messageTimer)
      observer.disconnect()
      onScreen.current = false
      instance?.destroy()
      player.current = null
      host.replaceChildren()
    }
  }, [active, id, title])

  function artwork() {
    resume.current = player.current?.getCurrentTime() ?? time
    playRequested.current = false
    player.current?.pauseVideo()
    setOpen(false)
    setReady(false)
    setPlaying(false)
    setStatus('')
  }

  useEffect(() => {
    if (blocked) {
      resume.current = player.current?.getCurrentTime() ?? resume.current
      playRequested.current = false
      setOpen(false)
      setReady(false)
      setPlaying(false)
    }
  }, [blocked])

  function toggle() {
    if (active && playing) {
      player.current?.pauseVideo()
      return
    }
    setStatus('Loading video…')
    if (active && ready && onScreen.current) {
      player.current?.playVideo()
      return
    }
    playRequested.current = true
    if (!active) {
      setOpen(true)
    } else if (!onScreen.current) {
      container.current?.scrollIntoView({ block: 'center' })
    }
  }

  function seek(value: number) {
    player.current?.seekTo(value, true)
    setTime(value)
  }

  function adjust(value: number) {
    volumeRef.current = value
    setVolume(value)
    player.current?.setVolume(value * 100)
  }

  return { active, container, ready, playing, duration, time, status, volume, adjust, artwork, toggle, seek }
}
