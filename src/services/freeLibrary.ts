import { normalize } from './discovery'

export const freeTracks = [
  { id: 'cipher', title: 'Cipher', artist: 'Kevin MacLeod', seconds: 231,
    url: import.meta.env.BASE_URL + 'free/cipher.mp3',
    page: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100844',
    license: 'https://creativecommons.org/licenses/by/4.0/' },
  { id: 'carefree', title: 'Carefree', artist: 'Kevin MacLeod', seconds: 205,
    url: import.meta.env.BASE_URL + 'free/carefree.mp3',
    page: 'https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1400037',
    license: 'https://creativecommons.org/licenses/by/4.0/' },
] as const
export type FreeTrack = (typeof freeTracks)[number]

export function findFreeTracks(query: string) {
  const words = normalize(query).split(' ').filter(Boolean)
  return freeTracks.filter(item => {
    const name = normalize(item.title + ' ' + item.artist + ' free full tracks')
    return words.every(word => name.includes(word))
  })
}
