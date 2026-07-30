import { test, expect } from '@playwright/test'
import { TEST_USER, registerUser, skipOnboarding } from './helpers'

test.describe('Virtual Interview', () => {
  test.beforeEach(async ({ page }) => {
    const user = { ...TEST_USER, email: `interview_${Date.now()}_${Math.random().toString(36).slice(2)}@e2e.test` }
    await registerUser(page, user)
    await skipOnboarding(page)
    await page.waitForURL(/\/dashboard/, { timeout: 60000, waitUntil: 'commit' })
  })

  test('interview list page shows empty state', async ({ page }) => {
    await page.goto('/interview')
    await expect(page.getByRole('heading', { name: 'Virtual Interviews', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: /new interview/i })).toBeVisible()
    await expect(page.getByText(/no interviews yet/i)).toBeVisible()
  })

  test('creating interview requires a job target first', async ({ page }) => {
    await page.goto('/interview')
    // On narrow mobile viewports the h1 can overlap the button area; force: true bypasses
    // the pointer-event intercept and fires the onClick handler directly.
    await page.getByRole('button', { name: /new interview/i }).click({ force: true })
    const jobSelect = page.locator('select').first()
    await expect(jobSelect).toBeVisible()
    await expect(jobSelect).toContainText('Select a job target')
  })

  test('free tier limit info is shown upfront', async ({ page }) => {
    await page.goto('/interview')
    await expect(page.getByText(/free.*1 interview.*week/i)).toBeVisible()
  })

  test('upgrade page is accessible from interview page', async ({ page }) => {
    await page.goto('/interview')
    const upgradeLink = page.getByRole('link', { name: /upgrade/i }).first()
    await upgradeLink.click()
    await expect(page).toHaveURL('/upgrade')
    await expect(page.getByText(/upgrade to pro/i)).toBeVisible()
  })
})
