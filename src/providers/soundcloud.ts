import { z } from 'zod'
import { apiUrl, capabilities, fetchJSON, safeUrl, track, type Provider } from './shared'

const endpoint = safeUrl(import.meta.env.VITE_SOUNDCLOUD_SEARCH_URL)
const song = z.object({ urn: z.string().optional(), id: z.union([z.number(), z.string()]).optional(), title: z.string(), duration: z.number(),
  permalink_url: z.string(), artwork_url: z.string().nullish(), display_date: z.string().optional(),
  access: z.string().optional(), user: z.object({ username: z.string() }),
  publisher_metadata: z.object({ artist: z.string().nullish(), isrc: z.string().nullish(),
    album_title: z.string().nullish() }).nullish(),
})

export const soundcloud: Provider = {
  id: 'soundcloud', requirements: 'Requires a SoundCloud app and an authorized search service.',
  capabilities: capabilities(Boolean(endpoint), { isrc: Boolean(endpoint), embed: Boolean(endpoint) }),
  async search(query, signal) {
    if (!endpoint) throw new Error('Configure an HTTPS SoundCloud search service.')
    const link = safeUrl(query, ['soundcloud.com', 'on.soundcloud.com'])
    const url = link ? apiUrl(endpoint, { url: link }) : apiUrl(endpoint, { q: query })
    const data = await fetchJSON(url, signal)
    const rows = link ? [song.parse(data)] : z.union([song.array(), z.object({ collection: song.array() })]).parse(data)
    return (Array.isArray(rows) ? rows : rows.collection).flatMap(item => {
      const permalink = safeUrl(item.permalink_url, ['soundcloud.com'])
      const id = item.urn ?? item.id
      if (!id) return []
      return [track('soundcloud', String(id), { title: item.title, artist: item.publisher_metadata?.artist || item.user.username,
        duration: item.duration / 1000, release: item.display_date, artwork: item.artwork_url ?? undefined, link: permalink,
        isrc: item.publisher_metadata?.isrc ?? undefined, album: item.publisher_metadata?.album_title ?? undefined,
        embed: permalink && item.access === 'playable' ? apiUrl('https://w.soundcloud.com/player/', { url: permalink }).href : undefined,
      })]
    })
  },
}
