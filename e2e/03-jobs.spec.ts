import { test, expect } from '@playwright/test'
import { TEST_USER, registerUser, skipOnboarding } from './helpers'

test.describe('Job Targets', () => {
  test.beforeEach(async ({ page }) => {
    const user = { ...TEST_USER, email: `jobs_${Date.now()}_${Math.random().toString(36).slice(2)}@e2e.test` }
    await registerUser(page, user)
    await skipOnboarding(page)
    await page.waitForURL(/\/dashboard/, { timeout: 60000, waitUntil: 'commit' })
  })

  test('jobs page shows empty state with CTA', async ({ page }) => {
    await page.goto('/jobs')
    await expect(page.getByRole('heading', { name: 'Job Targets', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: /add.*first job/i })).toBeVisible()
  })

  test('new job form has required fields', async ({ page }) => {
    await page.goto('/jobs/new')
    await expect(page.getByPlaceholder(/e\.g\. Senior Product Manager/i)).toBeVisible()
    await expect(page.getByPlaceholder(/e\.g\. Siemens/i)).toBeVisible()
    await expect(page.getByPlaceholder(/job description/i)).toBeVisible()
  })

  test('create a job target navigates to detail page', async ({ page }) => {
    await page.goto('/jobs/new')
    await page.getByPlaceholder(/e\.g\. Senior Product Manager/i).fill('Software Engineer')
    await page.getByPlaceholder(/e\.g\. Siemens/i).fill('Test Corp')
    await page.getByPlaceholder(/job description/i).fill('We are looking for a Software Engineer with 3+ years of experience in web development. Skills: React, Node.js, TypeScript.')
    await page.getByRole('button', { name: /create job target/i }).click()
    await expect(page).toHaveURL(/\/jobs\/[a-z0-9]{20,}/, { timeout: 60000 })
  })

  test('job detail page has action links', async ({ page }) => {
    await page.goto('/jobs/new')
    await page.getByPlaceholder(/e\.g\. Senior Product Manager/i).fill('Product Manager')
    await page.getByPlaceholder(/e\.g\. Siemens/i).fill('Acme Inc')
    await page.getByPlaceholder(/job description/i).fill('Product Manager role requiring 5 years experience in agile product development.')
    await page.getByRole('button', { name: /create job target/i }).click()
    await page.waitForURL(/\/jobs\/[a-z0-9]{20,}/, { timeout: 60000, waitUntil: 'commit' })
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
    await expect(page.getByRole('link', { name: /practice quiz/i })).toBeVisible({ timeout: 20000 })
    await expect(page.getByRole('link', { name: /mock interview/i })).toBeVisible({ timeout: 20000 })
  })

  test('validation prevents empty job title', async ({ page }) => {
    await page.goto('/jobs/new')
    await page.getByRole('button', { name: /create job target/i }).click()
    await expect(page.getByText(/job title required/i)).toBeVisible()
  })
})
