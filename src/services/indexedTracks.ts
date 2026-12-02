import { track } from '../providers/shared'
import { normalize, similarity } from './discovery'

const releaseArtwork = 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/7b/f0/fe/7bf0fe5b-79fd-61da-06ad-5e52c154e7f7/194690696541_cover.jpg/800x800bb.jpg'

const youtubeRelease = (id: string, title: string, duration: number) => track('youtube', id, {
  title, duration, artist: 'LUCKI & F1LTHY', album: 'WAKE UP LUCKI',
  link: 'https://www.youtube.com/watch?v=' + id,
  embed: 'https://www.youtube-nocookie.com/embed/' + id,
  artwork: releaseArtwork,
})

export const needed = youtubeRelease('tm6ugJbYZAc', 'NEEDED', 125)
const appleNeeded = track('apple', '1597214228', {
  title: needed.title, artist: needed.artist, album: needed.album, duration: 125,
  link: 'https://music.apple.com/us/song/1597214228',
  artwork: releaseArtwork,
})
const catalog = [
  needed,
  youtubeRelease('HWNWQ9iZmh4', '2019', 140),
  youtubeRelease('yKVjR0YS3Ww', 'WHERE I BE', 132),
  youtubeRelease('TUsUQbI0gME', 'U.G.K', 136),
  track('spotify', '794Mb38wHT0cH0SxlNuyKD', {
    title: 'WHERE I BE', artist: needed.artist, album: needed.album, duration: 132, artwork: releaseArtwork,
    link: 'https://open.spotify.com/track/794Mb38wHT0cH0SxlNuyKD',
  }),
  track('apple', '1597213924', {
    title: '2019', artist: needed.artist, album: needed.album, duration: 140, artwork: releaseArtwork,
    link: 'https://music.apple.com/us/song/1597213924',
  }),
  appleNeeded,
  track('apple', '1597213921', {
    title: 'U.G.K', artist: needed.artist, album: needed.album, duration: 136, artwork: releaseArtwork,
    link: 'https://music.apple.com/us/song/1597213921',
  }),
]

export function indexedAppleMatch(selected: ReturnType<typeof track>) {
  return sameRecording(selected, 'apple')
}

export function indexedYouTubeMatch(selected: ReturnType<typeof track>) {
  return sameRecording(selected, 'youtube')
}

function sameRecording(selected: ReturnType<typeof track>, provider: 'apple' | 'youtube') {
  return catalog.find(item => item.provider === provider
    && normalize(item.title) === normalize(selected.title) && normalize(item.artist) === normalize(selected.artist)
    && Math.abs((item.duration ?? 0) - (selected.duration ?? 0)) <= 2)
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
