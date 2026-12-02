export const faces = [
  { family: '"Barlow Condensed", sans-serif', weight: 800, tracking: -0.023, height: 0.91 },
  { family: '"Instrument Serif", Georgia, serif', weight: 400, tracking: -0.009, height: 1.03 },
  { family: '"IBM Plex Mono", monospace', weight: 400, tracking: -0.045, height: 1.16 },
  { family: '"Barlow Condensed", sans-serif', weight: 500, tracking: 0.06, height: 0.99 },
  { family: '"Instrument Serif", Georgia, serif', weight: 400, tracking: -0.01, height: 1.06, italic: true },
]

export interface Settings {
  palette: 'mixed' | 'editorial' | 'industrial'
  scale: number; intensity: number; variety: number; speed: number; offset: number; persistence: boolean
  reduced: boolean; background: 'charcoal' | 'acid' | 'rust' | 'grain' | 'reactive'; color: 'default' | 'white'
}
export const defaults: Settings = {
  palette: 'mixed', scale: 1, intensity: 0.8, variety: 0.85, speed: 1, offset: 0,
  reduced: false, persistence: false, background: 'charcoal', color: 'default',
}
export type Measure = (text: string, font: string, tracking: number) => number

export function seeded(seed: number, index: number) {
  let state = (seed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = Math.imul(state ^ (state >>> 15), state | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function wrap(text: string, width: number, measure: (text: string) => number) {
  return text.split('\n').flatMap(paragraph => {
    const tokens = paragraph.match(/\S+\s*|\s+/gu) ?? ['']
    const lines: string[] = []
    let line = ''
    for (const token of tokens) {
      if (line && measure((line + token).trimEnd()) > width) {
        lines.push(line.trimEnd())
        line = ''
      }
      for (const letter of Array.from(token)) {
        if (line && measure((line + letter).trimEnd()) > width) {
          lines.push(line.trimEnd())
          line = ''
        }
        line += letter
      }
    }
    return [...lines, line.trimEnd()]
  })
}

const regions = [[0.06, 0.15], [0.90, 0.71], [0.59, 0.25], [0.2, 0.82], [0.43, 0.49], [0.92, 0.04]]
export function visualChoices(seed: number, index: number, palette: Settings['palette']) {
  const eligible = palette === 'editorial' ? [1, 4, 3] : palette === 'industrial' ? [0, 2, 3] : [0, 1, 2, 3, 4]
  let history: number[] = []
  let face = -1
  let transition = -1
  for (let line = 0; line <= index; line++) {
    const random = seeded(seed, line)
    const available = regions.map((_, i) => i).filter(i => !history.includes(i))
    history = [...history.slice(-1), available[Math.floor(random() * available.length)]]
    const fonts = eligible.filter(i => i !== face)
    face = fonts[Math.floor(random() * fonts.length)]
    const transitions = [0, 1, 2, 3].filter(i => i !== transition)
    transition = transitions[Math.floor(random() * transitions.length)]
  }
  return { region: history.at(-1) ?? 0, face, transition }
}

export function compose(text: string, index: number, seed: number, width: number, height: number,
  settings: Settings, measure: Measure, duration: number, emphasis = false, energy = 0) {
  const choice = visualChoices(seed, index, settings.palette)
  const face = faces[choice.face] ?? faces[0]
  const random = seeded(seed + 11, index)
  const margin = Math.min(32, width * 0.07, height * 0.08)
  const roomW = Math.max(1, width - margin * 2)
  const roomH = Math.max(1, height - margin * 2)
  const rotation = settings.reduced ? 0 : (random() - 0.5) * 8 * settings.variety
  const radians = Math.abs(rotation * Math.PI / 180)
  const textWidth = Math.max(1, roomW * (0.72 + random() * 0.21) - roomH * Math.sin(radians))
  const pressure = Math.min(1.16, 0.86 + Math.min(duration, 5) * 0.04 + Number(emphasis) * 0.13 + energy * 0.14)
  let size = Math.max(1, Math.min(roomW * 0.29, roomH * 0.63, 172) * (0.55 + random() * 0.45) * settings.scale * pressure)
  const measuredAt = (size: number) => {
    const font = [face.italic ? 'italic' : 'normal', face.weight, size + 'px', face.family].join(' ')
    return (value: string) => measure(value, font, size * face.tracking) + size * 0.14
  }
  const words = (text.match(/\S+/gu) ?? []).filter(word => Array.from(word).length <= 24)
  const widestWord = Math.max(1, ...words.map(measuredAt(size)))
  if (widestWord > textWidth) size = Math.max(1, size * textWidth / widestWord * 0.98)
  let lines: string[] = []
  let boxW = 0
  let boxH = 0
  let boundW = 0
  let boundH = 0
  while (true) {
    const measured = measuredAt(size)
    lines = wrap(text, textWidth, measured)
    boxW = Math.max(...lines.map(measured), 1)
    boxH = (lines.length * face.height + 0.23) * size
    boundW = boxW * Math.cos(radians) + boxH * Math.sin(radians)
    boundH = boxH * Math.cos(radians) + boxW * Math.sin(radians)
    if (size <= 1 || (boundW <= roomW && boundH <= roomH)) break
    size = Math.max(1, size * 0.87)
  }
  const [xBias, yBias] = regions[choice.region].map(value => 0.5 + (value - 0.5) * settings.variety)
  return {
    face, size, lines, rotation, boxW, boxH, boundW, boundH, transition: choice.transition,
    align: xBias < 0.42 ? 'left' : xBias > 0.65 ? 'right' : 'center',
    x: margin + (roomW - boundW) * xBias + (boundW - boxW) / 2,
    y: margin + (roomH - boundH) * yBias + (boundH - boxH) / 2,
  } as const
}

let context: CanvasRenderingContext2D | null = null
export const browserMeasure: Measure = (text, font, tracking) => {
  context ??= document.createElement('canvas').getContext('2d')
  if (!context) throw new Error('Text measurement is unavailable.')
  context.font = font
  const metrics = context.measureText(text)
  return Math.max(metrics.width, metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight)
    + Math.max(0, Array.from(text).length - 1) * Math.max(0, tracking)
}
