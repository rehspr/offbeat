export interface Word { at: number; text: string }
export interface Cue { at: number; text: string; words?: Word[]; until?: number }
export interface Lyrics { cues: Cue[]; plain: string; instrumental: boolean }

const timestamp = /\[(\d+):(\d{2}(?:\.\d+)?)\]/g
const wordMark = /<(\d+):(\d{2}(?:\.\d+)?)>/g
const seconds = (minutes: string, value: string) => Number(minutes) * 60 + Number(value)

function mediaTime(value: string): number {
  if (/^\d+(\.\d+)?s$/.test(value)) return Number(value.slice(0, -1))
  if (/^\d+(\.\d+)?ms$/.test(value)) return Number(value.slice(0, -2)) / 1000
  if (!/^\d+:\d{2}:\d{2}(\.\d+)?$/.test(value)) return NaN
  return value.split(':').reduce((time, part) => time * 60 + Number(part), 0)
}

export function parseLyrics(source: string): Lyrics {
  if (/<(?:\w+:)?tt[\s>]/.test(source) && typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(source, 'application/xml')
    if (doc.querySelector('parsererror')) throw new Error('This TTML file is invalid.')
    const cues = Array.from(doc.getElementsByTagNameNS('*', 'p')).map(p => {
      const at = mediaTime(p.getAttribute('begin') ?? '')
      const until = mediaTime(p.getAttribute('end') ?? '')
      const words = Array.from(p.getElementsByTagNameNS('*', 'span')).map(span => ({
        at: mediaTime(span.getAttribute('begin') ?? ''), text: span.textContent ?? '',
      })).filter(word => Number.isFinite(word.at))
      const text = Array.from(p.childNodes).map(node => node.nodeName.toLowerCase() === 'br' ? '\n' : node.textContent).join('')
      return { at, text, words, until: Number.isFinite(until) ? until : undefined }
    }).filter(cue => Number.isFinite(cue.at)).sort((a, b) => a.at - b.at)
    if (!cues.length) throw new Error('TTML needs timed paragraphs using clock or second offsets.')
    return { cues, plain: cues.map(c => c.text).join('\n'), instrumental: false }
  }

  const offset = Number(source.match(/\[offset:([+-]?\d+)\]/i)?.[1] ?? 0) / 1000
  const cues = source.split(/\r?\n/).flatMap(line => {
    const times = Array.from(line.matchAll(timestamp))
    if (!times.length) return []
    const content = line.replace(timestamp, '')
    const marks = Array.from(content.matchAll(wordMark))
    const firstTime = seconds(times[0][1], times[0][2])
    return times.map(time => {
      const at = seconds(time[1], time[2])
      const words = marks.map((mark, i) => ({
        at: Math.max(0, Number((seconds(mark[1], mark[2]) + (at - firstTime) + offset).toFixed(6))),
        text: content.slice(mark.index + mark[0].length, marks[i + 1]?.index),
      }))
      return { at: Math.max(0, at + offset), text: content.replace(wordMark, ''), words }
    })
  }).sort((a, b) => a.at - b.at)
  return {
    cues,
    plain: cues.length ? cues.map(c => c.text).join('\n') : source,
    instrumental: /^\s*\[?instrumental\]?\s*$/i.test(source),
  }
}

export function cueAt(cues: Cue[], time: number): number {
  let lo = 0
  let hi = cues.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (cues[mid].at <= time) lo = mid + 1
    else hi = mid
  }
  const until = cues[lo - 1]?.until
  return until !== undefined && time >= until ? -1 : lo - 1
}

export function alignWords(cue: Cue, lines: string[]) {
  let cursor = 0
  const words = (cue.words ?? []).flatMap(({ text }, index) => {
    const start = text ? cue.text.indexOf(text, cursor) : -1
    if (start < 0) return []
    cursor = start + text.length
    return [{ start, end: cursor, index }]
  })
  cursor = 0
  return lines.map(line => {
    const start = cue.text.indexOf(line, cursor)
    if (start < 0) return [{ text: line, index: -1 }]
    const end = start + line.length
    cursor = end
    let written = start
    const parts = words.filter(word => word.start < end && word.end > start).flatMap(word => {
      const low = Math.max(start, word.start)
      const high = Math.min(end, word.end)
      const gap = cue.text.slice(written, low)
      written = high
      return [{ text: gap, index: -1 }, { text: cue.text.slice(low, high), index: word.index }]
    })
    return [...parts, { text: cue.text.slice(written, end), index: -1 }].filter(part => part.text)
  })
}
