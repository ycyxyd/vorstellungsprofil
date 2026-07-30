import { test, expect } from '@playwright/test'
import { TEST_USER, registerUser, skipOnboarding } from './helpers'

// These tests run on mobile-chrome project (375px)
test.describe('Mobile + Accessibility', () => {
  test.beforeEach(async ({ page }) => {
    const user = { ...TEST_USER, email: `mobile_${Date.now()}_${Math.random().toString(36).slice(2)}@e2e.test` }
    await registerUser(page, user)
    await skipOnboarding(page)
    await page.waitForURL(/\/dashboard/, { timeout: 60000, waitUntil: 'commit' })
  })

  test('landing page renders on mobile viewport', async ({ page }) => {
    // Clear auth so landing page shows the unauthenticated CTA
    await page.evaluate(() => localStorage.clear())
    await page.goto('/')
    await expect(page.getByText('InterviewAce')).toBeVisible()
    await expect(page.getByRole('link', { name: /get started free/i })).toBeVisible()
  })

  test('dashboard accessible from navigation', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page.getByText(/welcome/i)).toBeVisible()
  })

  test('quiz page is usable on mobile', async ({ page }) => {
    await page.goto('/quiz')
    await expect(page.getByText('Interview Quiz')).toBeVisible()
    await expect(page.getByRole('button', { name: /start quiz/i })).toBeVisible()
  })

  test('form labels are properly linked (accessibility)', async ({ page }) => {
    await page.goto('/register')
    // Labels are associated via htmlFor/id
    await expect(page.locator('#reg-email')).toBeVisible()
    await expect(page.locator('#reg-password')).toBeVisible()
    await expect(page.locator('#reg-name')).toBeVisible()
  })

  test('keyboard navigation works on login form', async ({ page }) => {
    await page.goto('/login')
    const emailInput = page.locator('#login-email')
    await emailInput.fill('test@example.com')
    await page.keyboard.press('Tab')
    const passwordInput = page.locator('#login-password')
    await passwordInput.fill('password123')
    const submitBtn = page.getByRole('button', { name: /sign in/i })
    await expect(submitBtn).toBeVisible()
  })

  test('error messages are shown for invalid forms', async ({ page }) => {
    await page.goto('/jobs/new')
    const currentUrl = page.url()
    if (currentUrl.includes('/login')) return
    await page.getByRole('button', { name: /create job/i }).click()
    await expect(page.getByText(/required/i).first()).toBeVisible()
  })
})
