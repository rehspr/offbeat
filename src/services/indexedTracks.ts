import { track } from '../providers/shared'
import { normalize, similarity } from './discovery'

export const stageArtwork = import.meta.env.BASE_URL + 'offbeat-stage.webp'

const youtubeRelease = (id: string, title: string, duration: number) => track('youtube', id, {
  title, duration, artist: 'LUCKI & F1LTHY', album: 'WAKE UP LUCKI',
  link: 'https://www.youtube.com/watch?v=' + id,
  embed: 'https://www.youtube-nocookie.com/embed/' + id,
  artwork: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg',
})

export const needed = youtubeRelease('tm6ugJbYZAc', 'NEEDED', 125)
const appleNeeded = track('apple', '1597214228', {
  title: needed.title, artist: needed.artist, album: needed.album, duration: 125,
  link: 'https://music.apple.com/us/song/1597214228',
  embed: 'https://embed.music.apple.com/us/album/wake-up-lucki/1597213915?i=1597214228&theme=dark',
  artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/7b/f0/fe/7bf0fe5b-79fd-61da-06ad-5e52c154e7f7/194690696541_cover.jpg/800x800bb.jpg',
})
const catalog = [
  needed,
  youtubeRelease('HWNWQ9iZmh4', '2019', 140),
  track('spotify', '794Mb38wHT0cH0SxlNuyKD', {
    title: 'WHERE I BE', artist: needed.artist, album: needed.album, duration: 132,
    link: 'https://open.spotify.com/track/794Mb38wHT0cH0SxlNuyKD',
  }),
  track('apple', '1597213924', {
    title: '2019', artist: needed.artist, album: needed.album, duration: 140,
    link: 'https://music.apple.com/us/song/1597213924',
  }),
  appleNeeded,
  track('apple', '1597213921', {
    title: 'U.G.K', artist: needed.artist, album: needed.album, duration: 136,
    link: 'https://music.apple.com/us/song/1597213921',
  }),
]

export function indexedVideo(selected: ReturnType<typeof track>) {
  return catalog.find(item => item.provider === 'youtube' && item.embed && identical(item, selected))
}

export function indexedPreview(selected: ReturnType<typeof track>) {
  return identical(appleNeeded, selected) ? appleNeeded : undefined
}

function identical(left: ReturnType<typeof track>, right: ReturnType<typeof track>) {
  return normalize(left.artist) === normalize(right.artist) && normalize(left.title) === normalize(right.title)
    && Math.abs((left.duration ?? 0) - (right.duration ?? 0)) < 4
}

export function searchIndex(query: string, provider: string) {
  const clean = normalize(query.replace(/\bfilthy\b/gi, 'F1LTHY'))
  return catalog.filter(item => {
    if (provider !== 'all' && item.provider !== provider) return false
    if (!clean) return true
    const haystack = normalize(item.title + ' ' + item.artist + ' ' + item.album)
    return query.trim() === item.link || clean.split(' ').every(token => haystack.includes(token))
      || (clean.length > 3 && similarity(clean, item.title) >= 0.65)
  })
}
