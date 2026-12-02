# Offbeat

Offbeat is a single-page music player and kinetic typography studio. **NEEDED** by LUCKI & F1LTHY opens with its official *WAKE UP LUCKI* cover. Choose **Watch video** to play the official video. **All providers** also finds public full tracks from Audius, which use Offbeat's native player and show the cover during playback.

[Open Offbeat](https://rehspr.github.io/offbeat/)

## Development

Requires Node.js 22.12 or later and npm.

To run Offbeat locally, run `npm ci` and `npm run dev` from the project folder. Open the URL Vite prints, usually `http://localhost:5173/offbeat/`. Opening `index.html` directly shows the startup instructions because the source app needs Vite to compile TypeScript.

```sh
npm ci
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The default path is `/offbeat/` in development and production. Set `OFFBEAT_BASE` for a different repository name. GitHub Pages uses **Settings → Pages → Source → GitHub Actions**. The deploy workflow builds and tests on pushes to `main`. Use the environment keys in `.env.example` as local settings or GitHub Actions repository variables. Everything prefixed with `VITE_` ships to the browser.

## Music providers

| Provider | Implemented | Configuration |
| --- | --- | --- |
| Spotify | Catalog search, track links and ISRC queries | Register `https://rehspr.github.io/offbeat/` exactly as a redirect, set `VITE_SPOTIFY_CLIENT_ID`, and connect an eligible Spotify account using PKCE |
| Apple Music | Public catalog search and track URLs | Public search works without credentials. Set `VITE_APPLE_TOKEN_URL` to an HTTPS developer-token endpoint for the full catalog API, ISRC queries, and release UPC lookup. |
| YouTube Music | Music-related YouTube search, artwork and provider links | Set a public referrer-restricted `VITE_YOUTUBE_API_KEY` with YouTube Data API access |
| SoundCloud | Search, track-link resolution and artwork | An HTTPS SoundCloud search endpoint via `VITE_SOUNDCLOUD_SEARCH_URL`. See the optional integration below. |

The starter index, public Apple catalog, Audius search and pasted YouTube links work without provider credentials. Type a song or artist or paste an official YouTube or Audius track link. The starter recordings have matching official YouTube videos. YouTube keeps its branding and the Offbeat controls sit outside its video. **Artwork** returns to cover art and closes the YouTube video. Search results labeled **Full track** from Audius play natively when the upload allows public streaming.

The fullscreen button expands the whole Offbeat page with its controls visible. Native video fills the viewport behind those controls. Native video also lets you switch between **Artwork** and **Show video** during playback.

**Free full tracks** plays the complete recordings of **Cipher** and **Carefree** by Kevin MacLeod through Offbeat's player. They're also searchable by title under **All providers**. The files are re-encoded full-length MP3s published with attribution. [Music credits](public/free/CREDITS.md)

## Lyrics and visualization

Load an audio or video file, or enter a direct HTTPS video URL whose host allows cross-origin playback. Files stay in the browser. Video fills the viewport with lyrics above it. Import LRC, Enhanced LRC, basic TTML or plain text. Use **Time plain lyrics** in **Lyric settings** to set timestamps while listening. The same playback clock drives lyric placement, word emphasis, and the seek bar. **3D** tilts the media plane with pointer movement, and the shuffle control drifts between random angles. System reduced motion disables the drift and tilt.

Offbeat checks LRCLIB for a lyrics match automatically when you choose a catalog track and links to the matching record. Enable `VITE_ENABLE_LRCLIB` only with appropriate display and synchronization rights. Enabled builds fetch matched lyric text. On native playback, timed lyrics follow the playback clock. The five-band **EQ**, lyric effects and 3D transforms apply to native media. YouTube videos use the provider's player API for transport and volume.

**Signal / Noise** is still available from the import dialog as the original timed-lyrics example. Regenerate its WAV using `python scripts/make-demo.py`. See [DESIGN.md](DESIGN.md) for the visual system.
