import { join } from 'node:path'
import { expect, test } from '@playwright/test'

const sizes = [
  { width: 1440, height: 900 }, { width: 1366, height: 768 },
  { width: 768, height: 1024 }, { width: 390, height: 844 },
]
for (const viewport of sizes) {
  test('plays in a single stage at ' + viewport.width + 'px', async ({ page }, info) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const errors: Error[] = []
    page.on('pageerror', error => errors.push(error))
    await page.goto('./')
    const entry = page.url()
    await expect(page.getByRole('heading', { name: 'NEEDED', exact: true })).toBeVisible()
    const search = page.getByRole('searchbox')
    await search.fill('lucki')
    await page.getByRole('combobox', { name: 'Music provider' }).selectOption('spotify')
    await expect(search).toHaveValue('lucki')
    await search.focus()
    await expect(page.getByRole('button', { name: /WHERE I BE/ })).toBeVisible()
    await search.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: 'WHERE I BE' })).toBeVisible()
    await expect(search).toHaveValue('lucki')
    await expect(search).toHaveAttribute('aria-expanded', 'false')
    await expect(page).toHaveURL(entry)
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
    if (process.env.OFFBEAT_SCREENSHOTS) await page.screenshot({ path: info.outputPath('stage.png'), fullPage: true })
    await page.getByRole('button', { name: 'Import local media' }).click()
    await page.getByRole('button', { name: 'Try the original lyric example' }).click()
    const seek = page.getByRole('slider', { name: 'Seek' })
    await expect(seek).toBeEnabled()
    const phrase = page.locator('.lyric-phrase')
    await expect(phrase).toHaveAttribute('aria-label', 'A signal in the noise')
    const before = await phrase.evaluate(element => element.parentElement?.getAttribute('style'))
    const audio = page.locator('audio')
    await audio.evaluate(element => { (element as HTMLMediaElement).currentTime = 12.2 })
    await expect(phrase).toHaveAttribute('aria-label', 'Leave a light on')
    await audio.evaluate(element => { (element as HTMLMediaElement).currentTime = 0 })
    await expect(phrase).toHaveAttribute('aria-label', 'A signal in the noise')
    await expect.poll(() => phrase.evaluate(element => element.parentElement?.getAttribute('style'))).toBe(before)
    const [canvas, line] = await Promise.all([page.locator('.lyric-canvas').boundingBox(), phrase.boundingBox()])
    expect(canvas && line && line.x >= canvas.x - 1 && line.y >= canvas.y - 1).toBeTruthy()
    expect(canvas && line && line.x + line.width <= canvas.x + canvas.width + 1).toBeTruthy()
    await expect(page).toHaveURL(entry)
    if (process.env.OFFBEAT_SCREENSHOTS) await page.screenshot({ path: info.outputPath('lyrics.png'), fullPage: true })
    expect(errors).toEqual([])
  })
}

test('plays and mixes imported media and highlights timed words', async ({ page }) => {
  await page.addInitScript(() => {
    const create = AudioContext.prototype.createBiquadFilter
    const bands: BiquadFilterNode[] = []
    Object.defineProperty(window, 'offbeatBands', { value: bands })
    AudioContext.prototype.createBiquadFilter = function () {
      const band = create.call(this)
      bands.push(band)
      return band
    }
  })
  await page.goto('./')
  await page.getByRole('button', { name: 'Import local media' }).click()
  await page.getByLabel('Audio or video', { exact: true }).setInputFiles(join(process.cwd(), 'public', 'demo', 'signal-noise.wav'))
  await page.getByLabel('Or paste lyrics').fill('<tt xmlns="http://www.w3.org/ns/ttml"><body><div><p begin="0s" end="4s"><span begin="0s">Original</span> <span begin="2s">test phrase.</span></p></div></body></tt>')
  await page.getByRole('button', { name: 'Load local media' }).click()
  const phrase = page.locator('.lyric-phrase')
  await expect(phrase.locator('.active-word').first()).toContainText('Original')
  const audio = page.locator('audio')
  await audio.evaluate(element => { (element as HTMLMediaElement).currentTime = 2.3 })
  await expect(phrase.locator('.active-word').first()).toContainText('test')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
  await expect.poll(() => audio.evaluate(element => (element as HTMLMediaElement).currentTime)).toBeGreaterThan(2.33)
  await page.getByRole('button', { name: 'EQ' }).click()
  const spectrum = page.getByRole('img', { name: 'Live audio spectrum' })
  await expect.poll(() => spectrum.evaluate(element => {
    const canvas = element as HTMLCanvasElement
    const pixels = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height / 2).data
    return pixels?.some(value => value > 0)
  })).toBe(true)
  await page.getByRole('slider', { name: 'Bass' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByText('+1 dB', { exact: true })).toBeVisible()
  const bassGain = () => page.evaluate(() => {
    const bands: BiquadFilterNode[] = Reflect.get(window, 'offbeatBands')
    return bands[0].gain.value
  })
  await expect.poll(bassGain).toBeCloseTo(1, 1)
  await page.getByRole('button', { name: 'On', exact: true }).click()
  await expect.poll(bassGain).toBeCloseTo(0, 1)
  await expect(page.getByRole('slider', { name: 'Bass' })).toBeDisabled()
  await page.getByRole('button', { name: 'Bypassed' }).click()
  await expect.poll(bassGain).toBeCloseTo(1, 1)
  await page.getByRole('button', { name: 'Reset bands' }).click()
  await expect.poll(bassGain).toBeCloseTo(0, 1)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'EQ' })).toHaveAttribute('aria-expanded', 'false')
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  const paused = await audio.evaluate(element => (element as HTMLMediaElement).currentTime)
  await page.getByRole('button', { name: 'Lyric settings' }).click()
  const before = await page.locator('.line-position').getAttribute('style')
  await page.getByRole('button', { name: 'Regenerate composition' }).click()
  await expect.poll(() => page.locator('.line-position').getAttribute('style')).not.toBe(before)
  expect(await audio.evaluate(element => (element as HTMLMediaElement).currentTime)).toBe(paused)
})

test('plays the full video in the stage and controls it from the dock in the same tab', async ({ page }) => {
  await page.route('https://lrclib.net/api/v2/search?**', route => route.fulfill({
    json: [{ id: 2656696, trackName: 'NEEDED', artistName: 'LUCKI & F1LTHY', albumName: 'WAKE UP LUCKI', duration: 125,
      instrumental: false, hasSyncedLyrics: true, hasPlainLyrics: true }],
    headers: { 'access-control-allow-origin': '*' },
  }))
  await page.route('https://www.youtube-nocookie.com/embed/**', route => route.fulfill({ body: 'Video stage' }))
  await page.route('https://www.youtube.com/iframe_api', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.YT = { Player: class {
      constructor(frame, { events }) {
        this.events = events;
        this.time = 0;
        queueMicrotask(() => events.onReady({ target: this }));
      }
      playVideo() { this.events.onStateChange({ data: 1 }); }
      pauseVideo() { this.events.onStateChange({ data: 2 }); }
      getCurrentTime() { return this.time; }
      getDuration() { return 125; }
      seekTo(value) { this.time = value; }
      setVolume() {}
      destroy() {}
    }}; window.onYouTubeIframeAPIReady();`,
  }))
  await page.goto('./')
  const entry = page.url()
  const art = page.locator('.art-cover')
  await expect(art).toHaveAttribute('src', /mzstatic\.com.*194690696541_cover/)
  const search = page.getByRole('searchbox')
  await search.fill('needed lucki filthy')
  const dim = () => page.locator('.stage-shell').evaluate(element => getComputedStyle(element, '::after').opacity)
  const glow = () => page.locator('.spotlight').evaluate(element => getComputedStyle(element, '::after').opacity)
  await expect.poll(dim).toBe('1')
  await expect.poll(glow).toBe('1')
  await page.getByRole('button', { name: /NEEDED LUCKI/ }).first().click()
  await expect(search).toHaveValue('needed lucki filthy')
  await expect(search).toHaveAttribute('aria-expanded', 'false')
  await expect.poll(dim).toBe('0')
  await expect.poll(glow).toBe('0')
  await expect(page.getByText('Timed lyrics found')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Lyrics on Apple Music' })).toHaveAttribute('href', /1597214228/)
  await expect(page.locator('iframe')).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: 'Import local media' })).toBeHidden()
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeDisabled()
  await page.getByRole('button', { name: 'Watch video', exact: true }).click()
  const videoSurface = page.locator('.youtube-surface')
  const videoFrame = videoSurface.locator('iframe')
  await expect(videoFrame).toHaveAttribute('src', /embed\/tm6ugJbYZAc/)
  await expect(videoFrame).toHaveAttribute('src', /[?&]controls=0(?:&|$)/)
  await expect.poll(() => videoSurface.evaluate(element => element.getBoundingClientRect().width)).toBe(page.viewportSize()!.width)
  await expect(page.locator('.player-dock iframe')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
  await expect(page.getByRole('slider', { name: 'Seek' })).toHaveAttribute('max', '125')
  await page.getByRole('button', { name: 'Forward 10 seconds' }).click()
  await expect(page.getByRole('slider', { name: 'Seek' })).toHaveValue('10')
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).click()
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.classList.contains('stage-shell'))).toBe(true)
  await expect(page.getByRole('searchbox')).toBeInViewport()
  await expect(page.getByRole('region', { name: 'Now playing' })).toBeInViewport()
  await page.evaluate(() => document.exitFullscreen())
  await page.getByRole('button', { name: 'Artwork', exact: true }).click()
  await expect(page.locator('iframe')).toHaveCount(0)
  await expect(art).toBeVisible()
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Watch video', exact: true })).toBeVisible()
  await expect(page).toHaveURL(entry)
})

test('looks up lyrics when a song from the public Apple catalog is selected', async ({ page }) => {
  await page.route('https://itunes.apple.com/search?**', route => route.fulfill({
    json: { results: [{ kind: 'song', trackId: 121, collectionId: 155, trackName: 'Another single',
      artistName: 'Test artist', collectionName: 'Test album', trackTimeMillis: 183000,
      trackViewUrl: 'https://music.apple.com/us/album/test-album/155?i=121' }] },
    headers: { 'access-control-allow-origin': '*' },
  }))
  await page.route('https://itunes.apple.com/lookup?**', route => route.fulfill({
    json: { results: [{ kind: 'song', trackId: 122, collectionId: 155, trackName: 'Test recording',
      artistName: 'Test artist', collectionName: 'Test album', trackTimeMillis: 183000,
      trackViewUrl: 'https://music.apple.com/us/album/test-album/155?i=122' }] },
    headers: { 'access-control-allow-origin': '*' },
  }))
  await page.route('https://lrclib.net/api/v2/search?**', route => route.fulfill({
    json: [{ id: 11, trackName: 'Test recording', artistName: 'Test artist', albumName: 'Test album', duration: 183,
      instrumental: false, hasSyncedLyrics: true, hasPlainLyrics: true }],
    headers: { 'access-control-allow-origin': '*' },
  }))
  await page.goto('./')
  await page.getByRole('combobox', { name: 'Music provider' }).selectOption('apple')
  await page.getByRole('searchbox').fill('Test recording Test artist')
  const result = page.waitForRequest(request => {
    const url = new URL(request.url())
    return url.hostname === 'lrclib.net' && url.searchParams.get('track_name') === 'Test recording'
  })
  await page.getByRole('button', { name: /Test recording Test artist/i }).click()
  await result
  await expect(page.getByText('Timed lyrics found')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Lyrics on Apple Music' })).toHaveAttribute('href', /i=122/)
  await expect(page.getByRole('link', { name: 'LRCLIB', exact: true })).toHaveAttribute('href', /\/api\/get\/11$/)
  await expect(page.getByText('Full playback is unavailable for this track in Offbeat.')).toBeVisible()
  await expect(page.locator('iframe')).toHaveCount(0)
})

test('resolves a pasted YouTube link without a provider key', async ({ page }) => {
  await page.route('https://www.youtube.com/oembed?**', route => route.fulfill({
    json: { title: 'Test video', author_name: 'Test artist' },
    headers: { 'access-control-allow-origin': '*' },
  }))
  await page.route('https://www.youtube-nocookie.com/embed/**', route => route.fulfill({ body: 'Video stage' }))
  await page.route('https://www.youtube.com/iframe_api', route => route.fulfill({ contentType: 'application/javascript', body: '' }))
  await page.goto('./')
  await page.getByRole('combobox', { name: 'Music provider' }).selectOption('youtube')
  await page.getByRole('searchbox').fill('https://youtu.be/rJHwVNmZdnA')
  await page.getByRole('button', { name: /Test video Test artist/ }).click()
  await page.getByRole('button', { name: 'Watch video', exact: true }).click()
  await expect(page.locator('.youtube-surface iframe')).toHaveAttribute('src', /embed\/rJHwVNmZdnA/)
})

test('plays a public Audius result with its artwork and finds the song lyrics', async ({ page }) => {
  const track = {
    id: 'aExample', title: 'Fixture song', duration: 228, permalink: '/fixture-artist/fixture-song',
    user: { name: 'Fixture artist' }, artwork: { '480x480': 'https://media.example.test/art.svg' },
    is_streamable: true, is_stream_gated: false, is_available: true, access: { stream: true },
  }
  const headers = { 'access-control-allow-origin': '*' }
  await page.route('https://api.audius.co/v1/tracks/search?**', route => route.fulfill({ json: { data: [track] }, headers }))
  await page.route('https://api.audius.co/v1/tracks/aExample?**', route => route.fulfill({
    json: { data: { ...track, stream: { url: 'https://media.example.test/song.mp3' } } }, headers,
  }))
  await page.route('https://media.example.test/song.mp3', route => route.fulfill({ path: 'public/free/cipher.mp3', headers }))
  await page.route('https://media.example.test/art.svg', route => route.fulfill({
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="blue"/></svg>',
    contentType: 'image/svg+xml', headers,
  }))
  await page.route('https://lrclib.net/api/v2/search?**', route => {
    const title = new URL(route.request().url()).searchParams.get('track_name')
    return route.fulfill({ headers, json: title === 'Fixture song' ? [{
      id: 12, trackName: track.title, artistName: track.user.name, duration: track.duration,
      instrumental: false, hasSyncedLyrics: true, hasPlainLyrics: true,
    }] : [] })
  })
  await page.route('https://lrclib.net/api/get/12', route => route.fulfill({
    headers, json: { id: 12, trackName: track.title, artistName: track.user.name, duration: track.duration,
      instrumental: false, syncedLyrics: '[00:00.00]This original line belongs to the test fixture.' },
  }))
  await page.goto('./')
  await expect(page.getByRole('combobox', { name: 'Music provider' })).toHaveValue('all')
  await page.getByRole('searchbox').fill('Fixture song')
  await page.getByRole('button', { name: /Fixture song Fixture artist Audius/ }).click()
  await expect(page.getByRole('link', { name: 'LRCLIB', exact: true })).toHaveAttribute('href', /\/api\/get\/12$/)
  await expect(page.locator('.art-cover')).toHaveAttribute('src', track.artwork['480x480'])
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => page.locator('audio').evaluate(element => (element as HTMLAudioElement).currentTime)).toBeGreaterThan(0.1)
  if (process.env.VITE_ENABLE_LRCLIB === 'true') {
    await expect(page.locator('.lyric-phrase')).toHaveAttribute('aria-label', 'This original line belongs to the test fixture.')
  }
  await expect(page.getByRole('link', { name: 'Source on Audius' })).toBeVisible()
  await expect(page.locator('iframe')).toHaveCount(0)
})

test('plays entire licensed tracks in the native dock without uploads or embeds', async ({ page }) => {
  await page.goto('./')
  await page.getByRole('button', { name: 'Free full tracks' }).click()
  await page.getByRole('button', { name: /Cipher/ }).click()
  await expect(page.getByRole('heading', { name: 'Cipher' })).toBeVisible()
  const audio = page.locator('audio')
  await expect.poll(() => audio.evaluate(element => (element as HTMLAudioElement).duration)).toBeGreaterThan(225)
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await audio.evaluate(element => { (element as HTMLAudioElement).currentTime = 35 })
  await expect.poll(() => audio.evaluate(element => (element as HTMLAudioElement).currentTime)).toBeGreaterThan(35.08)
  await expect(page.getByRole('link', { name: 'CC BY 4.0' })).toBeVisible()
  await page.getByRole('searchbox').fill('Carefree')
  await page.getByRole('list', { name: 'Free full tracks' }).getByRole('button', { name: /Carefree/ }).click()
  await expect(page.getByRole('heading', { name: 'Carefree' })).toBeVisible()
  await expect.poll(() => audio.evaluate(element => (element as HTMLAudioElement).duration)).toBeGreaterThan(200)
  await expect(page.getByRole('dialog', { name: 'Import local media' })).toBeHidden()
  await expect(page.locator('iframe')).toHaveCount(0)
})

test('renders a native viewport-filling video, timed lyrics, and both 3D modes', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 640 })
  await page.goto('./')
  const bytes = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 160
    canvas.height = 90
    const context = canvas.getContext('2d')!
    context.fillStyle = '#3b739a'
    context.fillRect(0, 0, 160, 90)
    const stream = canvas.captureStream(12)
    const recorder = new MediaRecorder(stream)
    const data = new Promise<Blob>(resolve => recorder.addEventListener('dataavailable', event => resolve(event.data), { once: true }))
    const timer = setInterval(() => context.fillRect(0, 0, 80, 45), 45)
    recorder.start()
    await new Promise(resolve => setTimeout(resolve, 430))
    recorder.stop()
    clearInterval(timer)
    const blob = await data
    stream.getTracks().forEach(track => track.stop())
    return Array.from(new Uint8Array(await blob.arrayBuffer()))
  })
  await page.getByRole('button', { name: 'Import local media' }).click()
  await page.getByRole('checkbox', { name: /Use the title and cover for NEEDED/ }).check()
  await page.getByLabel('Audio or video', { exact: true }).setInputFiles({ name: 'test.webm', mimeType: 'video/webm', buffer: Buffer.from(bytes) })
  await page.getByLabel('Or paste lyrics').fill('[00:00.00]A timed line over the video')
  await page.getByRole('button', { name: 'Load local media' }).click()
  const video = page.locator('video')
  const plane = page.locator('.visual-plane')
  await expect(page.locator('.lyric-phrase')).toHaveAttribute('aria-label', 'A timed line over the video')
  await expect(video).toHaveCSS('object-fit', 'cover')
  const field = await video.boundingBox()
  expect(field).toEqual({ x: 0, y: 0, width: 1024, height: 640 })
  await video.evaluate(element => { (element as HTMLVideoElement).loop = true })
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).currentTime)).toBeGreaterThan(0.05)
  await page.getByRole('button', { name: 'Artwork', exact: true }).click()
  await expect(video).toBeHidden()
  await expect(page.locator('.art-cover')).toBeVisible()
  await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).paused)).toBe(false)
  await page.getByRole('button', { name: 'Show video', exact: true }).click()
  await expect(video).toBeVisible()
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).click()
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.classList.contains('stage-shell'))).toBe(true)
  await expect(page.getByRole('searchbox')).toBeInViewport()
  await expect(page.getByRole('region', { name: 'Now playing' })).toBeInViewport()
  await page.evaluate(() => document.exitFullscreen())

  await page.getByRole('button', { name: '3D pointer view' }).click()
  await page.mouse.move(910, 240)
  const transform = () => plane.evaluate(element => getComputedStyle(element).transform)
  await expect.poll(transform).toMatch(/^matrix3d/)
  await page.getByRole('button', { name: 'Randomize 3D view' }).click()
  const before = await transform()
  await expect.poll(transform).not.toBe(before)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect.poll(transform).toBe('none')
  await expect(page.locator('iframe')).toHaveCount(0)
})
