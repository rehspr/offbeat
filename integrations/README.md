# Optional provider Worker

Deploy worker.js as a separate Cloudflare Worker module if you have the relevant provider credentials. The GitHub Pages app works without it.

- Set OFFBEAT_ORIGIN to the site origin, such as https://rehspr.github.io, with no path or trailing slash.
- For /apple-token set APPLE_KEY_ID, APPLE_TEAM_ID and APPLE_PRIVATE_KEY using Worker secrets. The key is the full Apple Media Services .p8 PEM.
- For /soundcloud-search set SOUNDCLOUD_ID and SOUNDCLOUD_SECRET using Worker secrets. The endpoint accepts q or a provider permalink and calls the official SoundCloud API. Only the Worker handles the app access token.
- Configure rate limiting for these routes in the hosting service before enabling public access. An Origin check controls browser access and does not authenticate callers.
- Set VITE_APPLE_TOKEN_URL and VITE_SOUNDCLOUD_SEARCH_URL to the applicable HTTPS Worker route and rebuild the static app.
