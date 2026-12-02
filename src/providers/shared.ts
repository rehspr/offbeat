import { z } from 'zod'

export const providerNames = {
  spotify: 'Spotify', apple: 'Apple Music', youtube: 'YouTube Music', soundcloud: 'SoundCloud', audius: 'Audius',
} as const
export type ProviderId = keyof typeof providerNames
export type Capabilities = {
  search: boolean; metadata: boolean; isrc: boolean; upc: boolean; auth: boolean; embed: boolean
  fullPlayback: boolean; position: boolean; analysis: boolean; syncedLyrics: boolean; videos: boolean; visualization: boolean
}
export interface Track {
  id: string; provider: ProviderId; externalId: string; title: string; artist: string; featured?: string[]
  album?: string; release?: string; duration?: number; isrc?: string; upc?: string; explicit?: boolean
  artwork?: string; link?: string; embed?: string; playable?: boolean
}
export interface Provider {
  id: ProviderId; requirements: string; capabilities: Capabilities
  search: (query: string, signal: AbortSignal) => Promise<Track[]>
}

export function capabilities(configured: boolean, supported: Partial<Capabilities> = {}): Capabilities {
  return { search: configured, metadata: configured, isrc: false, upc: false, auth: false,
    embed: false, fullPlayback: false, position: false, analysis: false, syncedLyrics: false,
    videos: false, visualization: false, ...supported }
}

export function safeUrl(value?: string, hosts?: string[]) {
  if (!value) return undefined
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password
      && (!hosts || hosts.some(host => url.hostname === host || url.hostname.endsWith('.' + host)))) return url.href
  } catch { /* Some search queries are titles. */ }
}

export async function fetchJSON(url: string | URL, signal: AbortSignal, options?: RequestInit): Promise<unknown> {
  const response = await fetch(url, { ...options, signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]) })
  if (response.status === 429) throw new Error('The provider is rate limiting requests. Try again shortly.')
  if (response.status === 401 || response.status === 403) throw new Error('The provider requires a valid connection or additional access.')
  if (!response.ok) throw new Error('The provider returned an error (' + response.status + ').')
  return response.json()
}

export async function serviceToken(endpoint: string, signal: AbortSignal) {
  const url = safeUrl(endpoint)
  if (!url) throw new Error('Configure an HTTPS token service.')
  return z.object({ token: z.string().min(1) }).parse(await fetchJSON(url, signal, { cache: 'no-store' })).token
}

export function apiUrl(base: string, params: Record<string, string>) {
  const url = new URL(base)
  url.search = new URLSearchParams(params).toString()
  return url
}

export function track(provider: ProviderId, externalId: string, fields: Omit<Track, 'id' | 'provider' | 'externalId'>): Track {
  return { id: fields.isrc ? 'isrc:' + fields.isrc.toUpperCase() : provider + ':' + externalId,
    provider, externalId, ...fields, artwork: safeUrl(fields.artwork), link: safeUrl(fields.link) }
}
