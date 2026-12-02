import { useEffect, useRef, useState } from 'react'
import { FileAudio } from 'lucide-react'
import { Discovery } from './components/Discovery'
import { Studio, type MediaSource } from './components/Studio'
import { demoArtist, demoLyrics, demoTitle } from './engine/demo'
import { parseLyrics } from './engine/lyrics'
import { finishSpotifyAuth } from './providers/spotify'

function route() {
  return location.hash === '#/studio/demo' ? 'demo' : location.hash === '#/studio/local' ? 'local' : 'discover'
}

export default function App() {
  const [screen, setScreen] = useState(route)
  const [media, setMedia] = useState<MediaSource>()
  const [lyrics, setLyrics] = useState(() => parseLyrics(''))
  const [connected, setConnected] = useState(false)
  const [authMessage, setAuthMessage] = useState('')
  const [error, setError] = useState('')
  const input = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const change = () => setScreen(route())
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])

  useEffect(() => {
    void finishSpotifyAuth().then(success => {
      if (success) { setConnected(true); setAuthMessage('Spotify connected for this session.') }
    }).catch(error => setAuthMessage(error instanceof Error ? error.message : 'Spotify could not connect.'))
  }, [])

  useEffect(() => () => { if (media?.local) URL.revokeObjectURL(media.url) }, [media])

  const openDemo = () => { location.hash = '/studio/demo' }
  const openLocal = () => { setError(''); input.current?.showModal() }
  const back = () => { location.hash = '/' }

  if (screen === 'demo') return <Studio key="demo" source={{
    title: demoTitle, artist: demoArtist, url: import.meta.env.BASE_URL + 'demo/signal-noise.wav',
  }} lyrics={parseLyrics(demoLyrics)} onBack={back} />

  if (screen === 'local' && media) return <Studio key={media.url} source={media} lyrics={lyrics} onBack={back} />

  return <>
    <Discovery openDemo={openDemo} openLocal={openLocal} connected={connected} authMessage={authMessage} />
    <dialog className="modal" ref={input}>
      <div className="modal-head"><h2>Local studio</h2><form method="dialog"><button className="quiet">Close</button></form></div>
      <p className="muted">Choose media and lyrics you have permission to use. Your files stay on this device.</p>
      <form className="import-form" onSubmit={async event => {
        event.preventDefault()
        setError('')
        const form = new FormData(event.currentTarget)
        const song = form.get('media')
        const words = form.get('lyrics')
        if (!(song instanceof File) || !song.size) { setError('Choose an audio or video file.'); return }
        try {
          const text = words instanceof File && words.size ? await words.text() : String(form.get('paste') ?? '')
          setLyrics(parseLyrics(text))
          setMedia({ local: true, url: URL.createObjectURL(song), title: song.name.replace(/\.[^.]+$/, ''),
            artist: 'Local file', video: song.type.startsWith('video/') || /\.(mp4|m4v|webm|ogv|mov)$/i.test(song.name) })
          input.current?.close()
          location.hash = '/studio/local'
        } catch (error) { setError(error instanceof Error ? error.message : 'These lyrics could not be read.') }
      }}>
        <label className="file-label">Audio or video<input name="media" type="file" accept="audio/*,video/*,.m4a,.flac" required /></label>
        <label className="file-label">Lyrics file (optional)<input name="lyrics" type="file" accept=".lrc,.elrc,.ttml,.xml,.txt,text/plain" /></label>
        <label className="file-label">Or paste lyrics<textarea name="paste" rows={4} placeholder="[00:00.00] Your first lyric line" /></label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" type="submit"><FileAudio size={17} /> Open local visualizer</button>
      </form>
    </dialog>
  </>
}
