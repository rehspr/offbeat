import { describe, expect, it } from 'vitest'
import { compose, defaults, seeded, visualChoices } from '../../src/engine/composition'
import { cueAt, parseLyrics } from '../../src/engine/lyrics'

describe('lyrics', () => {
  it('sorts LRC, preserves punctuation, handles repeat marks and word times', () => {
    const parsed = parseLyrics('[offset:+100]\n[00:05.00]Hello!\n[00:01.00][00:03.00]<00:01.00>Wait <00:01.50>there.')
    expect(parsed.cues.map(cue => cue.at)).toEqual([1.1, 3.1, 5.1])
    expect(parsed.cues[1].words).toEqual([{ at: 3.1, text: 'Wait ' }, { at: 3.6, text: 'there.' }])
    expect(parsed.plain).toBe('Wait there.\nWait there.\nHello!')
    expect(cueAt(parsed.cues, 0)).toBe(-1)
    expect(cueAt(parsed.cues, 5.1)).toBe(2)
    expect(cueAt(parsed.cues, 1.1)).toBe(0)
  })

  it('handles finite end times and plain or instrumental lyrics', () => {
    expect(cueAt([{ at: 1, until: 2, text: 'Once' }], 2)).toBe(-1)
    expect(parseLyrics('[Instrumental]').instrumental).toBe(true)
    expect(parseLyrics('Plain text\nRetains newlines.').plain).toBe('Plain text\nRetains newlines.')
  })
})

it('can rewind deterministically and avoids repeating positions, fonts and motion', () => {
  expect(seeded(45, 8)()).toBe(seeded(45, 8)())
  expect(seeded(46, 8)()).not.toBe(seeded(45, 8)())
  const sequence = Array.from({ length: 100 }, (_, index) => visualChoices(45, index, 'mixed'))
  for (let i = 2; i < sequence.length; i++) {
    expect(sequence[i].region).not.toBe(sequence[i - 1].region)
    expect(sequence[i].region).not.toBe(sequence[i - 2].region)
    expect(sequence[i].face).not.toBe(sequence[i - 1].face)
    expect(sequence[i].transition).not.toBe(sequence[i - 1].transition)
  }
})

it('keeps hundreds of rotated, wrapped compositions within the measured viewport', () => {
  const measure = (text: string, font: string, space: number) => text.length * (parseFloat(font.match(/([\d.]+)px/)![1]) * 0.71 + Math.max(0, space))
  const texts = ['Night', 'A signal inside the noise.', 'A very long original line '.repeat(11), 'W'.repeat(80)]
  for (const [width, height] of [[300, 270], [740, 360], [1024, 585], [1600, 900]]) {
    for (let i = 0; i < 95; i++) {
      const result = compose(texts[i % texts.length], i, 6698, width, height, { ...defaults, scale: 1.6 }, measure, 4)
      const left = result.x + (result.boxW - result.boundW) / 2
      const top = result.y + (result.boxH - result.boundH) / 2
      expect(left).toBeGreaterThanOrEqual(0)
      expect(top).toBeGreaterThanOrEqual(0)
      expect(left + result.boundW).toBeLessThanOrEqual(width)
      expect(top + result.boundH).toBeLessThanOrEqual(height)
      if (i % texts.length !== 3) expect(result.lines.join(' ')).toBe(texts[i % texts.length].trimEnd())
    }
  }
})
