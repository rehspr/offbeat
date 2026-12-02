import { z } from 'zod'
import { apiUrl, capabilities, fetchJSON, safeUrl, serviceToken, track, type Provider } from './shared'

const endpoint = import.meta.env.VITE_APPLE_TOKEN_URL ?? ''
const song = z.object({ id: z.string(), attributes: z.object({
  name: z.string(), artistName: z.string(), albumName: z.string().optional(), durationInMillis: z.number(),
  releaseDate: z.string().optional(), isrc: z.string().optional(), url: z.string(), contentRating: z.string().optional(),
  artwork: z.object({ url: z.string() }).optional(),
}) })
const album = z.object({
  attributes: z.object({ upc: z.string().optional(), name: z.string(), releaseDate: z.string().optional() }),
  relationships: z.object({ tracks: z.object({ data: z.array(z.unknown()) }) }).optional(),
})

export const apple: Provider = {
  id: 'apple', requirements: 'Requires an Apple Music developer-token service.',
  capabilities: capabilities(Boolean(endpoint), { isrc: Boolean(endpoint), upc: Boolean(endpoint) }),
  async search(query, signal) {
    const token = await serviceToken(endpoint, signal)
    const link = safeUrl(query, ['music.apple.com'])
    const storefront = link ? new URL(link).pathname.split('/')[1] : 'us'
    const catalog = 'https://api.music.apple.com/v1/catalog/' + (/^[a-z]{2}$/.test(storefront) ? storefront : 'us')
    const urlId = link && (new URL(link).searchParams.get('i') ?? new URL(link).pathname.match(/\/song\/[^/]+\/(\d+)/)?.[1])
    const direct = urlId && /^\d+$/.test(urlId) ? urlId : undefined
    const albumId = link && !direct && new URL(link).pathname.match(/\/album\/(?:[^/]+\/)?(\d+)$/)?.[1]
    const barcode = query.trim().replace(/^upc:\s*/i, '').replace(/[ -]/g, '')
    const upc = /^\d{12,14}$/.test(barcode)
    const isrc = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/i.test(query.replaceAll('-', ''))
    const url = albumId ? apiUrl(catalog + '/albums/' + albumId, { include: 'tracks' })
      : upc ? apiUrl(catalog + '/albums', { 'filter[upc]': barcode, include: 'tracks' })
      : direct ? catalog + '/songs/' + direct
      : isrc ? apiUrl(catalog + '/songs', { 'filter[isrc]': query.replaceAll('-', '') })
        : apiUrl(catalog + '/search', { term: query, types: 'songs', limit: '10' })
    const data = await fetchJSON(url, signal, { headers: { Authorization: 'Bearer ' + token } })
    if (albumId || upc) {
      return z.object({ data: album.array() }).parse(data).data.flatMap(release =>
        (release.relationships?.tracks.data ?? []).flatMap(item => {
          const row = song.safeParse(item)
          return row.success ? [appleTrack(row.data, release.attributes)] : []
        }))
    }
    const rows = direct || isrc ? z.object({ data: song.array() }).parse(data).data
      : z.object({ results: z.object({ songs: z.object({ data: song.array() }).optional() }) }).parse(data).results.songs?.data ?? []
    return rows.map(row => appleTrack(row))
  },
}

function appleTrack({ id, attributes: a }: z.infer<typeof song>, release?: z.infer<typeof album>['attributes']) {
  return track('apple', id, {
      title: a.name, artist: a.artistName, album: release?.name ?? a.albumName, duration: a.durationInMillis / 1000,
      release: release?.releaseDate ?? a.releaseDate, upc: release?.upc,
      isrc: a.isrc, artwork: a.artwork?.url.replace('{w}', '320').replace('{h}', '320'), link: a.url,
      explicit: a.contentRating === 'explicit',
  })
}
