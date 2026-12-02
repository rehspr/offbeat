import { join } from 'node:path'
import { expect, test } from '@playwright/test'

const dims = [
  { width: 1440, height: 900 }, { width: 1366, height: 768 },
  { width: 768, height: 1024 }, { width: 390, height: 844 },
]
for (const viewport of dims) {
  test('discovers and seeks at ' + viewport.width + 'px', async ({ page }, info) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const errors: Error[] = []
    page.on('pageerror', error => errors.push(error))
    await page.goto('./')
    await expect(page.getByRole('heading', { name: 'Find a track.' })).toBeVisible()
    await page.getByRole('searchbox').fill('signal noise')
    await page.getByRole('button', { name: 'Apple Music', exact: true }).click()
    await expect(page.getByRole('searchbox')).toHaveValue('signal noise')
    if (!process.env.VITE_APPLE_TOKEN_URL && !process.env.OFFBEAT_BROWSER_URL) {
      await expect(page.getByText('Requires an Apple Music developer-token service.')).toBeVisible()
    }
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
    if (process.env.OFFBEAT_SCREENSHOTS) await page.screenshot({ path: info.outputPath('discovery.png'), fullPage: true })
    await page.getByRole('button', { name: 'Open visualizer' }).click()
    const seek = page.getByRole('slider', { name: 'Seek' })
    await expect(seek).toBeEnabled()
    const phrase = page.locator('.lyric-phrase')
    await expect(phrase).toHaveText('A signal in the noise')
    const before = await phrase.evaluate(element => element.parentElement?.getAttribute('style'))
    const audio = page.locator('audio')
    await audio.evaluate(element => { (element as HTMLMediaElement).currentTime = 12.2 })
    await expect(phrase).toHaveText('Leave a light on')
    await audio.evaluate(element => { (element as HTMLMediaElement).currentTime = 0 })
    await expect(phrase).toHaveText('A signal in the noise')
    await expect.poll(() => phrase.evaluate(element => element.parentElement?.getAttribute('style'))).toBe(before)
    const [canvas, line] = await Promise.all([page.locator('.lyric-canvas').boundingBox(), phrase.boundingBox()])
    expect(canvas && line && line.x >= canvas.x - 1 && line.y >= canvas.y - 1).toBeTruthy()
    expect(canvas && line && line.x + line.width <= canvas.x + canvas.width + 1).toBeTruthy()
    if (process.env.OFFBEAT_SCREENSHOTS) await page.screenshot({ path: info.outputPath('studio.png'), fullPage: true })
    expect(errors).toEqual([])
  })
}

test('plays, pauses, regenerates and imports author-supplied TTML', async ({ page }) => {
  await page.goto('./#/studio/demo')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
  await expect.poll(() => page.locator('audio').evaluate(element => (element as HTMLMediaElement).currentTime)).toBeGreaterThan(0.03)
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  const paused = await page.locator('audio').evaluate(element => (element as HTMLMediaElement).currentTime)
  await page.getByRole('button', { name: 'Settings' }).click()
  const before = await page.locator('.line-position').getAttribute('style')
  await page.getByRole('button', { name: 'Regenerate composition' }).click()
  await expect.poll(() => page.locator('.line-position').getAttribute('style')).not.toBe(before)
  expect(await page.locator('audio').evaluate(element => (element as HTMLMediaElement).currentTime)).toBe(paused)
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: 'Back to discovery' }).click()
  await page.getByRole('button', { name: 'Local studio' }).click()
  await page.getByLabel('Audio or video').setInputFiles(join(process.cwd(), 'public', 'demo', 'signal-noise.wav'))
  await page.getByLabel('Or paste lyrics').fill('<tt xmlns="http://www.w3.org/ns/ttml"><body><div><p begin="0s" end="4s"><span begin="0s">Original</span> <span begin="2s">test phrase.</span></p></div></body></tt>')
  await page.getByRole('button', { name: 'Open local visualizer' }).click()
  await expect(page.locator('.lyric-phrase')).toHaveText('Original test phrase.')
  await expect(page.locator('.lyric-phrase .active-word').first()).toContainText('Original')
  await page.locator('audio').evaluate(element => { (element as HTMLMediaElement).currentTime = 2.3 })
  await expect(page.locator('.lyric-phrase .active-word').first()).toContainText('test')
})
