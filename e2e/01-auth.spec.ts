import { test, expect } from '@playwright/test'
import { TEST_USER, registerUser, loginUser, skipOnboarding } from './helpers'

const user = { ...TEST_USER, email: `auth_${Date.now()}@e2e.test` }

test.describe('Authentication', () => {
  test('landing page loads and shows key CTA', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('InterviewAce').first()).toBeVisible()
    await expect(page.getByRole('link', { name: /get started free/i })).toBeVisible()
    await expect(page.locator('nav').getByText('EN')).toBeVisible()
  })

  test('register new user and redirect to onboarding', async ({ page }) => {
    await registerUser(page, user)
    await expect(page).toHaveURL(/\/(onboarding|dashboard)/, { timeout: 15000 })
  })

  test('onboarding wizard is navigable', async ({ page }) => {
    const onbUser = { ...user, email: `onb_${Date.now()}@e2e.test` }
    await registerUser(page, onbUser)
    await page.waitForURL(/\/onboarding/, { timeout: 15000 })
    await expect(page.getByText(/welcome/i).first()).toBeVisible()
    await page.getByRole('button', { name: /let.s go/i }).click()
    await expect(page.getByText(/interview language/i)).toBeVisible()
    await page.getByRole('button', { name: /continue/i }).click()
    await page.getByRole('button', { name: /skip for now/i }).first().click()
    await page.getByRole('button', { name: /skip for now/i }).first().click()
    await expect(page.getByText(/you.re all set/i)).toBeVisible()
  })

  test('login with correct credentials', async ({ page }) => {
    const loginUser2 = { ...user, email: `login_${Date.now()}@e2e.test` }
    await registerUser(page, loginUser2)
    await page.waitForURL(/\/(onboarding|dashboard)/, { timeout: 15000 })
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await loginUser(page, loginUser2)
    await expect(page).toHaveURL(/\/(onboarding|dashboard)/, { timeout: 15000 })
  })

  test('login with wrong password shows error', async ({ page }) => {
    await page.goto('/login')
    await page.locator('#login-email').fill('wrong@example.com')
    await page.locator('#login-password').fill('wrongpassword')
    await page.getByRole('button', { name: /sign in/i }).click()
    await expect(page.getByText(/invalid/i)).toBeVisible({ timeout: 8000 })
  })

  test('protected route redirects unauthenticated users', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login/, { timeout: 8000 })
  })

  test('register with invalid email shows validation error', async ({ page }) => {
    await page.goto('/register')
    await page.locator('#reg-name').fill('Test')
    await page.locator('#reg-email').fill('not-an-email')
    await page.locator('#reg-password').fill('password123')
    await page.getByRole('button', { name: /create.*account/i }).click()
    await expect(page.getByText(/invalid email/i)).toBeVisible()
  })
})
