# Offbeat

Offbeat is a single-page music player and kinetic typography studio. **NEEDED** by LUCKI & F1LTHY opens as the featured track. The player can show the official YouTube visualizer or the Apple Music preview with animated artwork. Search drops over the artwork, keeps your query after selection, and uses the provider dropdown to filter the results.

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

The starter index includes a small set of tracks from *WAKE UP LUCKI* and works without provider credentials. Configure the providers in the table to search their live catalogs. Offbeat can show a verified matching video from YouTube while still linking to the selected provider. When the featured video is unavailable, the official Apple Music widget provides its preview. Provider widgets retain their own controls.

## Lyrics and visualization

Use **Import local media** to load an audio or video file and LRC, Enhanced LRC, basic TTML or plain text lyrics on the same stage. Files stay in the browser. The studio uses the media element as its playback clock. Use **Time plain lyrics** in **Lyric settings** to set timestamps while listening. Use **EQ** for local bass, mids and treble. Lyric settings also include a timing offset, palettes, backgrounds, regeneration, transition controls and reduced motion. Browser support for media codecs and fullscreen varies.

Recording matches use ISRC and metadata checks, including recording-version labels. Enable `VITE_ENABLE_LRCLIB` only with appropriate display rights. When enabled, the selected track can show verified lyrics with attribution in a reading view. Kinetic lyric playback and the equalizer use local or original demo media. Provider embeds have a separate playback and rights model.

**Signal / Noise** is still available from the import dialog as the original timed-lyrics example. Regenerate its WAV using `python scripts/make-demo.py`. See [DESIGN.md](DESIGN.md) for the visual system.
