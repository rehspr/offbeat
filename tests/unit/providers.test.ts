import { afterEach, expect, it, vi } from 'vitest'

const signal = new AbortController().signal
const reply = (value: unknown) => Response.json(value)
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules() })

it('looks up an Apple UPC as a release and retains track-specific identifiers', async () => {
  vi.stubEnv('VITE_APPLE_TOKEN_URL', 'https://service.example/apple-token')
  const fetcher = vi.fn(async (input: URL | string) => {
    const url = new URL(input)
    if (url.hostname === 'service.example') return reply({ token: 'test-developer-token' })
    expect(url.pathname).toBe('/v1/catalog/us/albums')
    expect(url.searchParams.get('filter[upc]')).toBe('012345678902')
    return reply({ data: [{ attributes: { name: 'Test release', upc: '012345678902' }, relationships: {
      tracks: { data: [{ id: '123', attributes: { name: 'Test song', artistName: 'Independent artist', durationInMillis: 190000,
        isrc: 'USJ7Z2600001', url: 'https://music.apple.com/us/album/test/12?i=123' } }] },
    } }] })
  })
  vi.stubGlobal('fetch', fetcher)
  const { apple } = await import('../../src/providers/apple')
  const rows = await apple.search('UPC:012345678902', signal)
  expect(rows[0]).toMatchObject({ id: 'isrc:USJ7Z2600001', album: 'Test release', upc: '012345678902', duration: 190 })
})

it('loads YouTube details and preserves embed restrictions', async () => {
  vi.stubEnv('VITE_YOUTUBE_API_KEY', 'test-public-key')
  const fetcher = vi.fn(async (input: URL | string) => {
    const url = new URL(input)
    if (url.pathname.endsWith('/search')) {
      expect(url.searchParams.get('videoCategoryId')).toBe('10')
      return reply({ items: [{ id: { videoId: 'idcode12345' } }] })
    }
    return reply({ items: [{ id: 'idcode12345', snippet: { title: 'Elan - Noise (Official Video)', channelTitle: 'Elan',
      thumbnails: {}, publishedAt: '2026-01-01' }, contentDetails: { duration: 'PT3M20S' }, status: { embeddable: false } }] })
  })
  vi.stubGlobal('fetch', fetcher)
  const { youtube } = await import('../../src/providers/youtube')
  const [row] = await youtube.search('elan noise', signal)
  expect(row).toMatchObject({ title: 'Noise (Official Video)', artist: 'Elan', duration: 200 })
  expect(row.embed).toBeUndefined()
  expect(fetcher).toHaveBeenCalledTimes(2)
})

it('uses the authorized SoundCloud endpoint without a client token', async () => {
  vi.stubEnv('VITE_SOUNDCLOUD_SEARCH_URL', 'https://service.example/soundcloud-search')
  const fetcher = vi.fn(async (input: URL | string, options: RequestInit) => {
    expect(new URL(input).hostname).toBe('service.example')
    expect(new URL(input).searchParams.get('url')).toBe('https://soundcloud.com/user/track')
    expect(options.headers).toBeUndefined()
    return reply({ urn: 'soundcloud:tracks:987', title: 'Unreleased', duration: 226000, permalink_url: 'https://soundcloud.com/user/track',
      access: 'playable', user: { username: 'test artist' } })
  })
  vi.stubGlobal('fetch', fetcher)
  const { soundcloud } = await import('../../src/providers/soundcloud')
  const [row] = await soundcloud.search('https://soundcloud.com/user/track', signal)
  expect(row.externalId).toBe('soundcloud:tracks:987')
  expect(row.embed).toContain('https://w.soundcloud.com/player/')
})

it('validates a Spotify PKCE callback before exchanging its authorization code', async () => {
  vi.stubEnv('VITE_SPOTIFY_CLIENT_ID', 'test-client')
  vi.stubGlobal('location', { href: 'https://example.test/offbeat/?code=auth-code&state=bad', origin: 'https://example.test' })
  vi.stubGlobal('sessionStorage', { getItem: () => '{"verifier":"verifier","state":"expected"}', removeItem: vi.fn() })
  vi.stubGlobal('history', { replaceState: vi.fn() })
  const fetcher = vi.fn()
  vi.stubGlobal('fetch', fetcher)
  const { finishSpotifyAuth } = await import('../../src/providers/spotify')
  await expect(finishSpotifyAuth()).rejects.toThrow('could not be verified')
  expect(fetcher).not.toHaveBeenCalled()
})
