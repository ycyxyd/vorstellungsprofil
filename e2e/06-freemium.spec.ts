import { test, expect } from '@playwright/test'
import { TEST_USER, registerUser, skipOnboarding } from './helpers'

test.describe('Freemium Limits', () => {
  test.beforeEach(async ({ page }) => {
    const user = { ...TEST_USER, email: `freemium_${Date.now()}_${Math.random().toString(36).slice(2)}@e2e.test` }
    await registerUser(page, user)
    await skipOnboarding(page)
    await page.waitForURL(/\/dashboard/, { timeout: 60000, waitUntil: 'commit' })
  })

  test('dashboard shows upgrade banner for free users', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page.getByText(/free account limits/i)).toBeVisible()
    await expect(page.getByRole('link', { name: /upgrade to pro/i }).first()).toBeVisible()
  })

  test('quiz page shows free tier limit', async ({ page }) => {
    await page.goto('/quiz')
    await expect(page.getByText(/100|free/i).first()).toBeVisible()
  })

  test('upgrade page shows free vs pro comparison', async ({ page }) => {
    await page.goto('/upgrade')
    await expect(page.getByText(/9\.99/)).toBeVisible()
    await expect(page.getByText(/unlimited virtual interviews/i)).toBeVisible()
    await expect(page.getByText(/1 virtual interview per week/i)).toBeVisible()
  })

  test('sidebar shows upgrade prompt for free users', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page.getByText(/upgrade to pro/i).first()).toBeVisible()
  })

  test('upgrade page FAQ is present', async ({ page }) => {
    await page.goto('/upgrade')
    await expect(page.getByText('Can I cancel anytime?')).toBeVisible()
    await expect(page.getByText('What languages are supported?')).toBeVisible()
  })
})
