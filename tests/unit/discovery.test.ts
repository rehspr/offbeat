import { expect, it } from 'vitest'
import { safeUrl, track } from '../../src/providers/shared'
import { edition, normalize, rank, recordingConfidence } from '../../src/services/discovery'

const studio = track('apple', '1', { title: 'Lumière & Bruit', artist: 'Élan', duration: 245, isrc: 'USA1B1234567' })
const upload = track('youtube', '2', { title: 'Lumiere and Bruit (Official Video)', artist: 'Elan', duration: 248 })

it('normalizes titles and distinguishes recordings with the same name', () => {
  expect(normalize(studio.title)).toBe('lumiere and bruit')
  expect(studio.id).toBe('isrc:USA1B1234567')
  expect(recordingConfidence(studio, { ...upload, isrc: studio.isrc })).toBe(1)
  const remix = { ...upload, title: 'Lumiere and Bruit (Remix)', isrc: studio.isrc }
  expect(edition(remix)).toBe('remix')
  expect(recordingConfidence(studio, remix)).toBe(0)
  expect(recordingConfidence(studio, { ...upload, artist: 'Other artist', isrc: studio.isrc })).toBe(0)
})

it('ranks fuzzy titles and protects URL consumers', () => {
  expect(rank('brut', [{ ...upload, title: 'Other track' }, studio])[0]).toBe(studio)
  expect(safeUrl('javascript:alert(1)')).toBeUndefined()
  expect(safeUrl('https://youtube.com.evil.invalid/', ['youtube.com'])).toBeUndefined()
  expect(safeUrl('https://music.youtube.com/watch?v=x', ['youtube.com'])).toContain('youtube.com')
})
