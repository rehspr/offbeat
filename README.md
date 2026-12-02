# Offbeat

Offbeat is a single-page music player and kinetic typography studio. **NEEDED** by LUCKI & F1LTHY opens with its official *WAKE UP LUCKI* cover and a link to the official visualizer. Search dims the stage, keeps your query after selection, and uses the provider dropdown to filter the results.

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
| Apple Music | Catalog search, track URLs, ISRC queries, and release UPC lookup | An HTTPS token endpoint using an Apple Music developer key, via `VITE_APPLE_TOKEN_URL`. The endpoint returns `{"token":"signed-developer-token"}`. |
| YouTube Music | Music-related YouTube search, artwork and provider links | Set a public referrer-restricted `VITE_YOUTUBE_API_KEY` with YouTube Data API access |
| SoundCloud | Search, track-link resolution and artwork | An HTTPS SoundCloud search endpoint via `VITE_SOUNDCLOUD_SEARCH_URL`. See the optional integration below. |

The starter index includes a small set of tracks from *WAKE UP LUCKI* and works without provider credentials. Configure the providers in the table to search their live catalogs. Catalog results include the track's artwork where available and link to the original provider for streaming.

## Lyrics and visualization

Load an audio or video file, or enter a direct HTTPS video URL whose host allows cross-origin playback. Files stay in the browser. Video fills the viewport with lyrics above it. Import LRC, Enhanced LRC, basic TTML or plain text. Use **Time plain lyrics** in **Lyric settings** to set timestamps while listening. The same playback clock drives lyric placement, word emphasis, and the seek bar. **3D** tilts the media plane with pointer movement, and the shuffle control drifts between random angles. System reduced motion disables the drift and tilt.

**EQ** uses a five-band Web Audio filter chain, a live frequency display, volume, and bypass and reset controls. It processes the media playing in Offbeat. Enable `VITE_ENABLE_LRCLIB` only with appropriate display rights. When enabled, the selected track can show verified lyrics on stage, and Offbeat can attach the matching timed file when loading media for that track.

**Signal / Noise** is still available from the import dialog as the original timed-lyrics example. Regenerate its WAV using `python scripts/make-demo.py`. See [DESIGN.md](DESIGN.md) for the visual system.
