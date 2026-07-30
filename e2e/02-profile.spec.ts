import { test, expect } from '@playwright/test'
import { TEST_USER, registerUser, skipOnboarding } from './helpers'

test.describe('Profile', () => {
  test.beforeEach(async ({ page }) => {
    const user = { ...TEST_USER, email: `profile_${Date.now()}_${Math.random().toString(36).slice(2)}@e2e.test` }
    await registerUser(page, user)
    await skipOnboarding(page)
    await page.waitForURL(/\/dashboard/, { timeout: 60000, waitUntil: 'commit' })
  })

  test('profile page loads', async ({ page }) => {
    await page.goto('/profile')
    await expect(page.getByText('Your Professional Profile')).toBeVisible()
    await expect(page.getByText(/Resume \/ CV/i)).toBeVisible()
  })

  test('can paste resume and switch tabs', async ({ page }) => {
    await page.goto('/profile')
    const textarea = page.getByLabel('Resume text')
    await textarea.fill('Software Engineer with 5 years experience in React and Node.js. Skills: JavaScript, TypeScript, React, Node.js. Worked at Google, Meta.')
    await expect(page.getByText(/characters/i)).toBeVisible()
    await page.getByRole('button', { name: /social links/i }).click()
    await expect(page.getByPlaceholder('https://linkedin.com/in/yourname')).toBeVisible()
  })

  test('import from URL shows input', async ({ page }) => {
    await page.goto('/profile')
    const urlInput = page.getByLabel('Profile URL')
    await urlInput.fill('https://example.com/profile')
    await expect(urlInput).toHaveValue('https://example.com/profile')
  })
})
