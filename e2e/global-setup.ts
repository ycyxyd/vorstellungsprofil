import { chromium, type FullConfig } from '@playwright/test'

async function globalSetup(config: FullConfig) {
  const baseURL = (config.projects[0].use.baseURL as string) ?? 'http://localhost:3000'
  const browser = await chromium.launch()
  const context = await browser.newContext()
  const page = await context.newPage()

  // Use default waitUntil ('load') so JS bundles are compiled and React can hydrate.
  // Cold routes take 35-70s on first access; this one-time cost prevents test timeouts.
  const visit = async (path: string) => {
    try {
      await page.goto(`${baseURL}${path}`, { timeout: 120000 })
    } catch {}
  }

  // Warm public routes
  await visit('/')
  await visit('/login')
  await visit('/register')
  await visit('/upgrade')

  // Register a warmup user to compile auth-protected routes
  try {
    await page.goto(`${baseURL}/register`, { timeout: 120000 })
    await page.getByPlaceholder(/your name/i).fill('Warmup User')
    await page.getByPlaceholder(/you@example\.com/i).fill(`warmup_${Date.now()}@e2e.test`)
    await page.getByPlaceholder(/min\. 8/i).fill('Warmup1234!')
    await page.getByRole('button', { name: /create.*account/i }).click()
    await page.waitForURL(/\/(onboarding|dashboard)/, { timeout: 120000 })

    // Wait for onboarding to fully load and compile
    await page.waitForLoadState('load', { timeout: 120000 }).catch(() => {})

    // Skip onboarding to reach dashboard
    const skipBtn = page.getByRole('button', { name: /skip setup for now/i })
    if (await skipBtn.isVisible({ timeout: 120000 }).catch(() => false)) {
      await skipBtn.click()
      await page.waitForURL(/\/dashboard/, { timeout: 120000 })
      await page.waitForLoadState('load', { timeout: 60000 }).catch(() => {})
    }

    // Warm auth-protected routes (cookies/localStorage from registration are active)
    await visit('/profile')
    await visit('/jobs')
    await visit('/jobs/new')
    await visit('/quiz')
    await visit('/interview')
  } catch (e) {
    console.warn('\n[global-setup] Warmup partial failure (tests may be slower):', (e as Error).message)
  }

  await context.close()
  await browser.close()
}

export default globalSetup
