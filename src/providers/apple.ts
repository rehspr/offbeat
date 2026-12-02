import { z } from 'zod'
import { apiUrl, capabilities, fetchJSON, safeUrl, serviceToken, track, type Provider } from './shared'
import { normalize } from '../services/discovery'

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
const publicSong = z.object({
  kind: z.literal('song'), trackId: z.number().int(), collectionId: z.number().int(), trackName: z.string(),
  artistName: z.string(), collectionName: z.string().optional(), trackTimeMillis: z.number(),
  trackViewUrl: z.string(), artworkUrl100: z.string().optional(), trackExplicitness: z.string().optional(),
})

export function applePlayer(trackId: string, albumId?: string, storefront = 'us') {
  if (!/^\d+$/.test(trackId) || !/^[a-z]{2}$/.test(storefront)) return undefined
  const root = 'https://embed.music.apple.com/' + storefront
  return albumId && /^\d+$/.test(albumId)
    ? apiUrl(root + '/album/' + albumId, { i: trackId, theme: 'dark' }).href
    : apiUrl(root + '/song/' + trackId, { theme: 'dark' }).href
}

async function searchPublic(query: string, signal: AbortSignal) {
  const link = safeUrl(query, ['music.apple.com', 'itunes.apple.com'])
  const path = link ? new URL(link) : undefined
  const country = path?.pathname.match(/^\/([a-z]{2})\//)?.[1] ?? 'us'
  const songId = path?.searchParams.get('i') ?? path?.pathname.match(/\/song\/(?:[^/]+\/)?(\d+)$/)?.[1]
  const albumId = path?.pathname.match(/\/album\/(?:[^/]+\/)?(\d+)$/)?.[1]
  const id = songId ?? albumId
  if (safeUrl(query) && !id) return []
  const url = id
    ? apiUrl('https://itunes.apple.com/lookup', { id, entity: 'song', country })
    : apiUrl('https://itunes.apple.com/search', { term: query, media: 'music', entity: 'song', country, limit: '12' })
  const rows = await publicRows(url, signal)
  const words = normalize(query).split(' ')
  const matches = (song: z.infer<typeof publicSong>) => {
    const name = new Set(normalize(song.trackName + ' ' + song.artistName).split(' '))
    return words.every(word => name.has(word))
  }
  const release = !id && words.length > 1 && !rows.some(matches) ? rows.find(song => {
    const artist = normalize(song.artistName).split(' ')
    return words.length > artist.length && artist.every(word => words.includes(word))
  }) : undefined
  if (release) {
    const album = apiUrl('https://itunes.apple.com/lookup', { id: String(release.collectionId), entity: 'song', country })
    const recovered = await publicRows(album, signal).catch(() => [])
    rows.unshift(...recovered.filter(matches))
  }
  return rows.map(item => track('apple', String(item.trackId), {
    title: item.trackName, artist: item.artistName, album: item.collectionName, duration: item.trackTimeMillis / 1000,
    artwork: item.artworkUrl100?.replace(/100x100(?=bb\.)/, '800x800'),
    link: item.trackViewUrl, embed: applePlayer(String(item.trackId), String(item.collectionId), country),
    explicit: item.trackExplicitness === 'explicit',
  }))
}

async function publicRows(url: URL, signal: AbortSignal) {
  const data = z.object({ results: z.array(z.unknown()) }).parse(await fetchJSON(url, signal))
  return data.results.flatMap(row => {
    const parsed = publicSong.safeParse(row)
    return parsed.success ? [parsed.data] : []
  })
}

export const apple: Provider = {
  id: 'apple', requirements: 'Uses the public Apple catalog unless a developer-token service is configured.',
  capabilities: capabilities(true, { isrc: Boolean(endpoint), upc: Boolean(endpoint), embed: true }),
  async search(query, signal) {
    if (!endpoint) return searchPublic(query, signal)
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
  const link = safeUrl(a.url, ['music.apple.com'])
  const path = link ? new URL(link).pathname : ''
  return track('apple', id, {
      title: a.name, artist: a.artistName, album: release?.name ?? a.albumName, duration: a.durationInMillis / 1000,
      release: release?.releaseDate ?? a.releaseDate, upc: release?.upc,
      isrc: a.isrc, artwork: a.artwork?.url.replace('{w}', '320').replace('{h}', '320'), link: a.url,
      embed: applePlayer(id, path.match(/\/album\/(?:[^/]+\/)?(\d+)$/)?.[1], path.match(/^\/([a-z]{2})\//)?.[1]),
      explicit: a.contentRating === 'explicit',
  })
}
