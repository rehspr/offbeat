import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from '@playwright/test'

test('opening the source HTML directly shows startup help without asset errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  await page.goto(pathToFileURL(resolve('index.html')).href)
  await expect(page.getByRole('heading', { name: 'Open Offbeat' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open the live app' })).toHaveAttribute('href', 'https://rehspr.github.io/offbeat/')
  await expect(page.getByText('npm run dev', { exact: true })).toBeVisible()
  expect(errors).toEqual([])
})
