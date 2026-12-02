import { z } from 'zod'
import type { Track } from '../providers/shared'
import { apiUrl, fetchJSON, safeUrl } from '../providers/shared'

const editionPattern = /\b(live|remix|cover|acoustic|instrumental|demo|unreleased|sped[ -]up|slowed|reverb|clean|radio edit|reaction)\b/gi
export const normalize = (text = '') => text.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase()
  .replace(/&/g, ' and ').replace(/[^\p{Letter}\p{Number}]+/gu, ' ').trim()
const titleCore = (title: string) => normalize(title
  .replace(/\s*\((?:official (?:music )?video|official audio|lyrics?|visuali[sz]er|feat\..*?)\)/gi, '')
  .replace(/\s*\[(?:official (?:music )?video|official audio|lyrics?|visuali[sz]er)\]/gi, ''))
export const edition = (track: Track) => Array.from(new Set(
  Array.from(track.title.matchAll(editionPattern), match => normalize(match[0])),
)).sort().join(', ')

export function similarity(left: string, right: string) {
  const a = normalize(left)
  const b = normalize(right)
  if (!a || !b) return 0
  if (a === b) return 1
  const counts = (s: string) => {
    const result = new Map<string, number>()
    for (let i = 0; i < s.length - 1; i++) {
      const key = s.slice(i, i + 2)
      result.set(key, (result.get(key) ?? 0) + 1)
    }
    return result
  }
  const other = counts(b)
  const shared = [...counts(a)].reduce((sum, [key, n]) => sum + Math.min(n, other.get(key) ?? 0), 0)
  return a.length + b.length > 2 ? (2 * shared) / (a.length + b.length - 2) : 0
}

export function recordingConfidence(a: Track, b: Track) {
  const title = similarity(titleCore(a.title), titleCore(b.title))
  const artist = similarity(a.artist, b.artist)
  const delta = a.duration && b.duration ? Math.abs(a.duration - b.duration) : undefined
  if (edition(a) !== edition(b) || title < 0.67 || artist < 0.62 || (delta !== undefined && delta > 18)) return 0
  if (a.isrc && b.isrc) return a.isrc.toUpperCase() === b.isrc.toUpperCase() ? 1 : 0
  const duration = delta === undefined ? 0.28 : Math.max(0, 1 - delta / 15)
  const album = similarity(a.album ?? '', b.album ?? '')
  const guests = similarity(a.featured?.join(' ') ?? '', b.featured?.join(' ') ?? '')
  const release = Number(Boolean(a.release && b.release && a.release.slice(0, 4) === b.release.slice(0, 4)))
  return title * 0.43 + artist * 0.33 + duration * 0.17 + album * 0.04 + guests * 0.02 + release * 0.01
}

export function rank(query: string, tracks: Track[]) {
  if (safeUrl(query) || /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/i.test(query.replaceAll('-', ''))) return tracks
  const key = normalize(query)
  function rankTrack(track: Track) {
    const labels = [track.title, track.artist, track.album ?? '', track.title + ' ' + track.artist]
    return Math.max(...labels.map(label => normalize(label).includes(key) ? 1.05 : similarity(label, key)))
  }
  return [...tracks].sort((a, b) => rankTrack(b) - rankTrack(a))
}

const lyricsResponse = z.object({ id: z.number(), trackName: z.string(), artistName: z.string(),
  albumName: z.string().nullish(), duration: z.number(), instrumental: z.boolean(),
  plainLyrics: z.string().nullish(), syncedLyrics: z.string().nullish() })
export const lyricsEnabled = import.meta.env.VITE_ENABLE_LRCLIB === 'true'

export async function findLyrics(track: Track, signal: AbortSignal) {
  if (!lyricsEnabled || !track.duration || edition(track)) return undefined
  const data = await fetchJSON(apiUrl('https://lrclib.net/api/search', {
    track_name: track.title, artist_name: track.artist,
  }), signal)
  const candidates = lyricsResponse.array().parse(data)
  return candidates.map(row => ({ row, confidence: recordingConfidence(track, {
    ...track, isrc: undefined, title: row.trackName, artist: row.artistName,
    album: row.albumName ?? undefined, duration: row.duration, release: undefined, featured: undefined,
  }) })).filter(item => item.confidence >= 0.88)
    .sort((a, b) => Number(Boolean(b.row.syncedLyrics)) - Number(Boolean(a.row.syncedLyrics)) || b.confidence - a.confidence)[0]
}
