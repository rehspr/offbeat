export interface YouTubePlayback {
  playVideo(): void
  pauseVideo(): void
  seekTo(time: number, allowSeekAhead: boolean): void
  setVolume(percent: number): void
  getCurrentTime(): number
  getDuration(): number
  destroy(): void
}
interface Events {
  onReady: (event: { target: YouTubePlayback }) => void
  onStateChange: (event: { data: number }) => void
  onError: (event: { data: number }) => void
  onAutoplayBlocked: () => void
}
interface YouTubeApi {
  Player: new (iframe: HTMLIFrameElement, options: { events: Events }) => YouTubePlayback
}
interface YouTubeWindow extends Window {
  YT?: YouTubeApi
  onYouTubeIframeAPIReady?: () => void
}

let loading: Promise<YouTubeApi> | undefined

export function loadYouTubePlayer() {
  const host = window as YouTubeWindow
  if (host.YT?.Player) return Promise.resolve(host.YT)
  loading ??= new Promise<YouTubeApi>((resolve, reject) => {
    const previous = host.onYouTubeIframeAPIReady
    const script = document.createElement('script')
    script.async = true
    script.src = 'https://www.youtube.com/iframe_api'
    const cleanup = () => {
      clearTimeout(timeout)
      host.onYouTubeIframeAPIReady = previous
    }
    const fail = () => {
      cleanup()
      script.remove()
      reject(new Error('YouTube controls could not connect.'))
    }
    const timeout = window.setTimeout(fail, 10000)
    host.onYouTubeIframeAPIReady = () => {
      if (!host.YT?.Player) { fail(); return }
      cleanup()
      resolve(host.YT)
      previous?.()
    }
    script.addEventListener('error', fail, { once: true })
    document.head.append(script)
  }).catch((error: unknown) => { loading = undefined; throw error })
  return loading
}
