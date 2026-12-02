export interface YouTubeControls {
  playVideo(): void
  pauseVideo(): void
  seekTo(seconds: number, allowSeekAhead: boolean): void
  setVolume(percent: number): void
  getCurrentTime(): number
  getDuration(): number
  destroy(): void
}

interface Events {
  onReady: (event: { target: YouTubeControls }) => void
  onStateChange: (event: { data: number }) => void
  onError: () => void
}
interface YouTubeApi {
  Player: new (frame: HTMLIFrameElement, options: { events: Events }) => YouTubeControls
}
interface YouTubeWindow extends Window {
  YT?: YouTubeApi
  onYouTubeIframeAPIReady?: () => void
}

let pending: Promise<YouTubeApi> | undefined

export function loadYouTubeApi() {
  const host = window as YouTubeWindow
  if (host.YT?.Player) return Promise.resolve(host.YT)
  if (pending) return pending

  pending = new Promise<YouTubeApi>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://www.youtube.com/iframe_api'
    script.async = true
    const previous = host.onYouTubeIframeAPIReady
    const fail = () => {
      window.clearTimeout(timeout)
      host.onYouTubeIframeAPIReady = previous
      script.remove()
      reject(new Error('YouTube controls could not connect.'))
    }
    const timeout = window.setTimeout(fail, 10000)
    host.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeout)
      host.onYouTubeIframeAPIReady = previous
      if (host.YT?.Player) resolve(host.YT)
      else fail()
      previous?.()
    }
    script.addEventListener('error', fail, { once: true })
    document.head.append(script)
  }).catch((error: unknown) => { pending = undefined; throw error })
  return pending
}
