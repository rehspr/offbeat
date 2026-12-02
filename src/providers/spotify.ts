import { z } from 'zod'
import { apiUrl, capabilities, fetchJSON, safeUrl, track, type Provider } from './shared'

const client = import.meta.env.VITE_SPOTIFY_CLIENT_ID?.trim() ?? ''
const sessionKey = 'offbeat:spotify'
const redirect = () => location.origin + import.meta.env.BASE_URL
const tokenSchema = z.object({ access_token: z.string(), expires_in: z.number() })
const record = z.object({
  id: z.string(), name: z.string(), artists: z.array(z.object({ name: z.string() })).min(1),
  duration_ms: z.number(), explicit: z.boolean().optional(),
  album: z.object({ name: z.string(), release_date: z.string().optional(), images: z.array(z.object({ url: z.string() })) }),
  external_ids: z.object({ isrc: z.string().optional() }).optional(), external_urls: z.object({ spotify: z.string() }),
})
let token: z.infer<typeof tokenSchema> & { expiration: number } | undefined

function base64(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

export async function connectSpotify() {
  const verifier = base64(crypto.getRandomValues(new Uint8Array(48)))
  const state = base64(crypto.getRandomValues(new Uint8Array(24)))
  const challenge = base64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
  sessionStorage.setItem(sessionKey, JSON.stringify({ verifier, state }))
  location.assign(apiUrl('https://accounts.spotify.com/authorize', {
    client_id: client, response_type: 'code', redirect_uri: redirect(), state,
    code_challenge_method: 'S256', code_challenge: challenge,
  }))
}

export async function finishSpotifyAuth() {
  const url = new URL(location.href)
  if (!client || !url.searchParams.has('state')) return false
  const params = new URLSearchParams(url.search)
  const raw = sessionStorage.getItem(sessionKey)
  url.search = ''
  history.replaceState(null, '', url)
  sessionStorage.removeItem(sessionKey)
  const pending = z.object({ verifier: z.string(), state: z.string() }).safeParse(raw ? JSON.parse(raw) : null)
  const code = params.get('code')
  if (!pending.success || pending.data.state !== params.get('state') || !code) throw new Error('Spotify authorization was canceled or could not be verified.')
  const data = tokenSchema.parse(await fetchJSON('https://accounts.spotify.com/api/token', new AbortController().signal, {
    method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', client_id: client, code,
      redirect_uri: redirect(), code_verifier: pending.data.verifier }),
  }))
  token = { ...data, expiration: Date.now() + data.expires_in * 1000 }
  return true
}

export const spotify: Provider = {
  id: 'spotify', requirements: client ? 'Connect your approved Spotify account to search.' : 'Requires a Spotify client ID and approved account.',
  capabilities: capabilities(Boolean(client), { auth: Boolean(client), isrc: Boolean(client) }),
  async search(query, signal) {
    if (!token || token.expiration <= Date.now()) throw new Error('Connect Spotify to continue.')
    const link = safeUrl(query, ['open.spotify.com'])
    const direct = link && new URL(link).pathname.match(/\/track\/([A-Za-z0-9]+)$/)?.[1]
    const isrc = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/i.test(query.replaceAll('-', '')) ? 'isrc:' + query.replaceAll('-', '') : query
    const url = direct ? 'https://api.spotify.com/v1/tracks/' + direct
      : apiUrl('https://api.spotify.com/v1/search', { q: isrc, type: 'track', limit: '10' })
    const data = await fetchJSON(url, signal, { headers: { Authorization: 'Bearer ' + token.access_token } })
    const rows = direct ? [record.parse(data)] : z.object({ tracks: z.object({ items: record.array() }) }).parse(data).tracks.items
    return rows.map(item => track('spotify', item.id, {
      title: item.name, artist: item.artists[0].name, featured: item.artists.slice(1).map(a => a.name),
      album: item.album.name, release: item.album.release_date, duration: item.duration_ms / 1000, explicit: item.explicit,
      isrc: item.external_ids?.isrc, artwork: item.album.images[0]?.url, link: item.external_urls.spotify,
    }))
  },
}
