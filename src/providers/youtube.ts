import { z } from 'zod'
import { apiUrl, capabilities, fetchJSON, safeUrl, track, type Provider } from './shared'

const key = import.meta.env.VITE_YOUTUBE_API_KEY ?? ''
const video = z.object({ id: z.string(), snippet: z.object({
  title: z.string(), channelTitle: z.string(), publishedAt: z.string(),
  thumbnails: z.object({ medium: z.object({ url: z.string() }).optional() }),
}), contentDetails: z.object({ duration: z.string() }), status: z.object({ embeddable: z.boolean() }) })
const root = 'https://www.googleapis.com/youtube/v3/'

export function youtubeId(value: string) {
  const link = safeUrl(value, ['youtube.com', 'youtu.be'])
  if (!link) return undefined
  const url = new URL(link)
  const id = url.hostname === 'youtu.be' ? url.pathname.split('/')[1]
    : url.pathname === '/watch' ? url.searchParams.get('v')
      : url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)\/?$/)?.[1]
  return id && /^[\w-]{11}$/.test(id) ? id : undefined
}

async function publicVideo(id: string, signal: AbortSignal) {
  const link = 'https://www.youtube.com/watch?v=' + id
  const data = z.object({ title: z.string(), author_name: z.string(), thumbnail_url: z.string().optional() })
    .parse(await fetchJSON(apiUrl('https://www.youtube.com/oembed', { url: link, format: 'json' }), signal))
  return track('youtube', id, { title: data.title, artist: data.author_name, artwork: data.thumbnail_url, link,
    embed: 'https://www.youtube-nocookie.com/embed/' + id })
}

export const youtube: Provider = {
  id: 'youtube', requirements: 'Paste a YouTube link. Keyword search requires a YouTube Data API key.',
  capabilities: capabilities(Boolean(key), { videos: Boolean(key), embed: Boolean(key) }),
  async search(query, signal) {
    const direct = youtubeId(query)
    if (!key) return direct ? [await publicVideo(direct, signal)] : []
    let ids = direct && /^[\w-]{11}$/.test(direct) ? [direct] : []
    if (!ids.length) {
      const data = await fetchJSON(apiUrl(root + 'search', {
        key, part: 'snippet', type: 'video', videoCategoryId: '10', q: query, maxResults: '8',
      }), signal)
      ids = z.object({ items: z.array(z.object({ id: z.object({ videoId: z.string() }) })) })
        .parse(data).items.map(item => item.id.videoId)
    }
    if (!ids.length) return []
    const data = await fetchJSON(apiUrl(root + 'videos', { key, id: ids.join(','), part: 'snippet,status,contentDetails' }), signal)
    return z.object({ items: video.array() }).parse(data).items.flatMap(item => {
      if (!/^[\w-]{11}$/.test(item.id)) return []
      const time = item.contentDetails.duration.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/)
      const duration = time ? Number(time[1] || 0) * 3600 + Number(time[2] || 0) * 60 + Number(time[3] || 0) : undefined
      const pair = item.snippet.title.match(/^(.+?)\s+[-–—]\s+(.+)$/)
      return [track('youtube', item.id, { title: pair?.[2] ?? item.snippet.title,
        artist: pair?.[1] ?? item.snippet.channelTitle.replace(/ - Topic$/, ''), duration,
        release: item.snippet.publishedAt, artwork: item.snippet.thumbnails.medium?.url,
        link: 'https://www.youtube.com/watch?v=' + item.id,
        embed: item.status.embeddable ? 'https://www.youtube-nocookie.com/embed/' + item.id : undefined,
      })]
    })
  },
}
