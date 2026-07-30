import { Page } from '@playwright/test'

export const TEST_USER = {
  name: 'E2E Test User',
  email: `test_${Date.now()}@e2e.interviewace.dev`,
  password: 'Test1234!',
  language: 'en',
}

export async function registerUser(page: Page, user = TEST_USER) {
  // Use default waitUntil ('load') so React hydrates before we interact with the form.
  // 'domcontentloaded' returns before JS bundles execute, causing button clicks to
  // bypass React's onSubmit and fall through to native HTML GET form submission.
  await page.goto('/register')
  await page.getByPlaceholder(/your name/i).fill(user.name)
  await page.getByPlaceholder(/you@example\.com/i).fill(user.email)
  await page.getByPlaceholder(/min\. 8/i).fill(user.password)
  await page.getByRole('button', { name: /create.*account/i }).click()
  // 'commit' fires when client-side router.push changes the URL — no need to
  // wait for the /onboarding page itself to compile
  await page.waitForURL(/\/(onboarding|dashboard)/, { timeout: 60000, waitUntil: 'commit' })
}

export async function loginUser(page: Page, user = TEST_USER) {
  await page.goto('/login')
  await page.locator('#login-email').fill(user.email)
  await page.locator('#login-password').fill(user.password)
  await page.getByRole('button', { name: /sign in/i }).click()
  await page.waitForURL(/\/(onboarding|dashboard)/, { timeout: 60000, waitUntil: 'commit' })
}

export async function skipOnboarding(page: Page) {
  if (page.url().includes('/dashboard')) return

  // 'commit' in registerUser means we arrive at /onboarding before the page compiles.
  // Wait up to 60s for the first interactive element (cold compilation can take ~35s).
  const skipSetupBtn = page.getByRole('button', { name: /skip setup for now/i })
  if (await skipSetupBtn.isVisible({ timeout: 60000 }).catch(() => false)) {
    await skipSetupBtn.click()
    await page.waitForURL(/\/dashboard/, { timeout: 60000, waitUntil: 'commit' })
    return
  }

  // On resume/job steps: click "Skip for now" repeatedly
  for (let i = 0; i < 5; i++) {
    const skipBtn = page.getByRole('button', { name: /^skip for now$/i })
    if (await skipBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await skipBtn.click()
      await page.waitForTimeout(400)
    } else {
      break
    }
  }

  // On done step: click "Go to Dashboard"
  const dashBtn = page.getByRole('button', { name: /go to dashboard/i })
  if (await dashBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await dashBtn.click()
  }

  await page.waitForURL(/\/dashboard/, { timeout: 60000, waitUntil: 'commit' }).catch(() => {})
}
