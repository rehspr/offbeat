import { z } from 'zod'
import { apiUrl, capabilities, fetchJSON, safeUrl, serviceToken, track, type Provider } from './shared'

const endpoint = import.meta.env.VITE_APPLE_TOKEN_URL ?? ''
const song = z.object({ id: z.string(), attributes: z.object({
  name: z.string(), artistName: z.string(), albumName: z.string().optional(), durationInMillis: z.number(),
  releaseDate: z.string().optional(), isrc: z.string().optional(), url: z.string(), contentRating: z.string().optional(),
  artwork: z.object({ url: z.string() }).optional(),
}) })

export const apple: Provider = {
  id: 'apple', requirements: 'Requires an Apple Music developer-token service.',
  capabilities: capabilities(Boolean(endpoint), { isrc: Boolean(endpoint) }),
  async search(query, signal) {
    const token = await serviceToken(endpoint, signal)
    const link = safeUrl(query, ['music.apple.com'])
    const storefront = link ? new URL(link).pathname.split('/')[1] : 'us'
    const catalog = 'https://api.music.apple.com/v1/catalog/' + (/^[a-z]{2}$/.test(storefront) ? storefront : 'us')
    const urlId = link && (new URL(link).searchParams.get('i') ?? new URL(link).pathname.match(/\/song\/[^/]+\/(\d+)/)?.[1])
    const direct = urlId && /^\d+$/.test(urlId) ? urlId : undefined
    const isrc = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/i.test(query.replaceAll('-', ''))
    const url = direct ? catalog + '/songs/' + direct
      : isrc ? apiUrl(catalog + '/songs', { 'filter[isrc]': query.replaceAll('-', '') })
        : apiUrl(catalog + '/search', { term: query, types: 'songs', limit: '10' })
    const data = await fetchJSON(url, signal, { headers: { Authorization: 'Bearer ' + token } })
    const rows = direct || isrc ? z.object({ data: song.array() }).parse(data).data
      : z.object({ results: z.object({ songs: z.object({ data: song.array() }).optional() }) }).parse(data).results.songs?.data ?? []
    return rows.map(({ id, attributes: a }) => track('apple', id, {
      title: a.name, artist: a.artistName, album: a.albumName, duration: a.durationInMillis / 1000, release: a.releaseDate,
      isrc: a.isrc, artwork: a.artwork?.url.replace('{w}', '320').replace('{h}', '320'), link: a.url,
      explicit: a.contentRating === 'explicit',
    }))
  },
}
