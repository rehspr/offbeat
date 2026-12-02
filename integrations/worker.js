// Optional Worker module. Store all provider credentials in its secret store.
const appleToken = { value: '', expires: 0 }
let cloudToken
let exchange

function base64url(value) {
  return btoa(String.fromCharCode(...value)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
const json64 = value => base64url(new TextEncoder().encode(JSON.stringify(value)))

async function appleDeveloperToken(env) {
  const now = Math.floor(Date.now() / 1000)
  if (appleToken.expires - now > 60) return appleToken.value
  const pem = env.APPLE_PRIVATE_KEY.replace(/-----[^-]+-----|\s/g, '')
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), char => char.charCodeAt(0)),
    { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const expires = now + 900
  const payload = json64({ alg: 'ES256', kid: env.APPLE_KEY_ID }) + '.' +
    json64({ iss: env.APPLE_TEAM_ID, iat: now, exp: expires, origin: [env.OFFBEAT_ORIGIN] })
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(payload))
  appleToken.value = payload + '.' + base64url(new Uint8Array(signature))
  appleToken.expires = expires
  return appleToken.value
}

async function cloudAccess(env) {
  if (cloudToken && cloudToken.expires > Date.now()) return cloudToken.value
  exchange ??= (async () => {
    const response = await fetch('https://secure.soundcloud.com/oauth/token', {
      method: 'POST',
      headers: { Authorization: 'Basic ' + btoa(env.SOUNDCLOUD_ID + ':' + env.SOUNDCLOUD_SECRET) },
      body: new URLSearchParams({ grant_type: 'client_credentials' }),
      signal: AbortSignal.timeout(7000),
    })
    if (!response.ok) throw new Error('SoundCloud authorization failed.')
    const token = await response.json()
    if (typeof token.access_token !== 'string' || typeof token.expires_in !== 'number') throw new Error('Invalid token response.')
    cloudToken = { value: token.access_token, expires: Date.now() + Math.max(1, token.expires_in - 60) * 1000 }
    return cloudToken.value
  })().finally(() => { exchange = undefined })
  return exchange
}

function isPermalink(input) {
  try {
    const link = new URL(input)
    return link.protocol === 'https:' && !link.username && !link.password &&
      ['soundcloud.com', 'www.soundcloud.com', 'on.soundcloud.com'].includes(link.hostname)
  } catch { return false }
}

async function soundCloudRequest(target, env) {
  const token = await cloudAccess(env)
  const headers = { Authorization: 'OAuth ' + token, Accept: 'application/json' }
  const signal = AbortSignal.timeout(8000)
  let response = await fetch(target, { headers, redirect: 'manual', signal })
  if (response.status >= 300 && response.status < 400) {
    const redirect = new URL(response.headers.get('location') ?? '/', target)
    if (redirect.origin !== target.origin || !/^\/tracks\/(?:\d+|soundcloud:tracks:\d+)$/.test(redirect.pathname)) {
      return Response.json({ error: 'Link does not resolve to a track.' }, { status: 404 })
    }
    response = await fetch(redirect, { headers, redirect: 'error', signal })
  }
  if (response.status === 401) cloudToken = undefined
  if (!response.ok) return Response.json({ error: 'SoundCloud request failed.' }, { status: response.status === 429 ? 429 : 502 })
  return Response.json(await response.json())
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('origin')
    if (!origin || origin !== env.OFFBEAT_ORIGIN) return new Response(null, { status: 403 })
    const headers = {
      'Access-Control-Allow-Origin': origin, Vary: 'Origin', 'Cache-Control': 'no-store',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (request.method !== 'GET') return new Response(null, { status: 405, headers })
    const { pathname, searchParams } = new URL(request.url)
    try {
      if (pathname === '/apple-token') return Response.json({ token: await appleDeveloperToken(env) }, { headers })
      if (pathname !== '/soundcloud-search') return new Response(null, { status: 404, headers })
      const query = searchParams.get('q')?.trim()
      const link = searchParams.get('url')
      if ((link && !isPermalink(link)) || (!link && (!query || query.length < 2 || query.length > 250))) {
        return Response.json({ error: 'Supply a track query or SoundCloud permalink.' }, { status: 400, headers })
      }
      const target = new URL(link ? 'https://api.soundcloud.com/resolve' : 'https://api.soundcloud.com/tracks')
      target.search = new URLSearchParams(link ? { url: link } : { q: query, limit: '12', linked_partitioning: 'true' }).toString()
      const result = await soundCloudRequest(target, env)
      return Response.json(await result.json(), { status: result.status, headers })
    } catch {
      return Response.json({ error: 'Provider service unavailable.' }, { status: 502, headers })
    }
  },
}
