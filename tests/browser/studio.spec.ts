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
  await page.goto('./')
  await page.getByRole('button', { name: 'Import local media' }).click()
  await page.getByLabel('Audio or video').setInputFiles(join(process.cwd(), 'public', 'demo', 'signal-noise.wav'))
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
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  const paused = await audio.evaluate(element => (element as HTMLMediaElement).currentTime)
  await page.getByRole('button', { name: 'EQ' }).click()
  await page.getByRole('slider', { name: 'Bass' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByText('+1 dB', { exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'EQ' })).toHaveAttribute('aria-expanded', 'false')
  await page.getByRole('button', { name: 'Lyric settings' }).click()
  const before = await page.locator('.line-position').getAttribute('style')
  await page.getByRole('button', { name: 'Regenerate composition' }).click()
  await expect.poll(() => page.locator('.line-position').getAttribute('style')).not.toBe(before)
  expect(await audio.evaluate(element => (element as HTMLMediaElement).currentTime)).toBe(paused)
})

test('falls back to the official preview when the featured video is unavailable', async ({ page }) => {
  await page.route('https://www.youtube.com/iframe_api', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.YT = { Player: class {
      constructor(frame, { events }) {
        setTimeout(() => events.onReady({ target: this }), 0);
        setTimeout(() => events.onError({ data: 150 }), 20);
      }
      setVolume() {}
      playVideo() {}
      pauseVideo() {}
      destroy() {}
    }};
    window.onYouTubeIframeAPIReady();`,
  }))
  await page.route('https://www.youtube-nocookie.com/embed/**', route => route.fulfill({ body: 'Video player' }))
  await page.route('https://embed.music.apple.com/**', route => route.fulfill({ body: 'Apple Music preview' }))
  await page.goto('./')
  const search = page.getByRole('searchbox')
  await search.fill('needed lucki filthy')
  await page.getByRole('button', { name: /NEEDED LUCKI/ }).first().click()
  await expect(search).toHaveValue('needed lucki filthy')
  await expect(search).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('.official-audio iframe')).toHaveAttribute('src', /embed\.music\.apple\.com.*1597214228/)
  await expect(page.locator('.dock-status')).toContainText('Apple Music preview')
  await expect(page.locator('.stage-artwork')).toBeAttached()
  await page.getByRole('button', { name: 'Show artwork' }).click()
  await expect(page.locator('.official-audio iframe')).toHaveCount(0)
})
