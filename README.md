# Offbeat

Offbeat is a music discovery and kinetic typography studio built for GitHub Pages. Open the original **Signal / Noise** demo, or import a local audio or video file and lyrics. The local studio works without an account and keeps imported files in the browser.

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
| YouTube Music | Music-related YouTube search, matches and visible official embeds | Set a public referrer-restricted `VITE_YOUTUBE_API_KEY` with YouTube Data API access |
| SoundCloud | Search, track-link resolution and permitted official embeds | An HTTPS SoundCloud search endpoint via `VITE_SOUNDCLOUD_SEARCH_URL`. See the optional integration below. |

The default public build ships with provider credentials unset. YouTube Data API results are music videos and uploads. Spotify and Apple Music results link to their respective playback experiences. Provider embeds have their own visible controls and run separately from lyric visualization. Provider access and Apple Music subscription playback were unverified in the default build.

## Lyrics and visualization

The studio uses the media element as its playback clock. Load LRC, Enhanced LRC, basic TTML or plain text. Use **Time plain lyrics** to mark untimed lines during playback. Settings include a millisecond-capable timing offset, font and color palettes, backgrounds, regeneration, transition controls and reduced motion. Local audio analysis uses actual waveform amplitude for the reactive scene. Browser support for media codecs and fullscreen varies.

Recording suggestions use ISRC and metadata checks, including explicit recording-version labels. Suggestions show confidence and require selection. Enable `VITE_ENABLE_LRCLIB` only with appropriate display rights. When enabled, track details automatically look for lyrics and check recording metadata before displaying them with attribution. Genius is available as a search link. The studio only visualizes imported or original demo media and supports word emphasis when timing data is supplied. MusicKit JS subscription playback and full TTML timing profiles remain outside the implemented playback paths.

**Signal / Noise** is an original synthetic instrumental with original demonstration text. Regenerate its WAV using `python scripts/make-demo.py`. See [DESIGN.md](DESIGN.md) for the visual system.
