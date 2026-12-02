import { z } from 'zod'
import { apiUrl, capabilities, fetchJSON, safeUrl, track, type Provider } from './shared'

const base = 'https://api.audius.co/v1'
const validId = /^[a-zA-Z0-9]+$/
const availability = z.object({
  is_streamable: z.boolean(),
  is_stream_gated: z.boolean(),
  is_available: z.boolean(),
  access: z.object({ stream: z.boolean() }),
})
const song = availability.extend({
  id: z.string().regex(validId), title: z.string(), duration: z.number().positive(),
  permalink: z.string().regex(/^\/[\w-]+\/[\w-]+$/),
  user: z.object({ name: z.string() }),
  artwork: z.object({ '480x480': z.string().nullish(), '150x150': z.string().nullish() }).nullish(),
})

const canStream = (item: z.infer<typeof availability>) =>
  item.is_streamable && item.is_available && item.access.stream && !item.is_stream_gated

export const audius: Provider = {
  id: 'audius', requirements: 'Search Audius for songs you can play in Offbeat.',
  capabilities: capabilities(true, { fullPlayback: true, position: true }),
  async search(query, signal) {
    const link = safeUrl(query, ['audius.co'])
    if (!link && safeUrl(query)) return []
    const url = link ? apiUrl(base + '/resolve', { url: link })
      : apiUrl(base + '/tracks/search', { query, limit: '8', app_name: 'Offbeat' })
    const data = z.object({ data: z.unknown() }).parse(await fetchJSON(url, signal)).data
    return (Array.isArray(data) ? data : [data]).flatMap(row => {
      const parsed = song.safeParse(row)
      if (!parsed.success) return []
      const item = parsed.data
      return [track('audius', item.id, {
        title: item.title, artist: item.user.name, duration: item.duration,
        artwork: item.artwork?.['480x480'] ?? item.artwork?.['150x150'] ?? undefined,
        link: 'https://audius.co' + item.permalink, playable: canStream(item),
      })]
    })
  },
}

export async function resolveAudiusAudio(id: string, signal: AbortSignal) {
  if (!validId.test(id)) throw new Error('Invalid Audius track.')
  const details = availability.extend({ stream: z.object({ url: z.string() }).nullish() })
  const endpoint = apiUrl(base + '/tracks/' + id, { app_name: 'Offbeat' })
  const { data } = z.object({ data: details }).parse(await fetchJSON(endpoint, signal))
  const url = canStream(data) && safeUrl(data.stream?.url)
  if (!url) throw new Error('Audius has no public stream for this track.')
  return url
}
