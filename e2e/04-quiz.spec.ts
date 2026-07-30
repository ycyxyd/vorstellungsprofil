import { test, expect } from '@playwright/test'
import { TEST_USER, registerUser, skipOnboarding } from './helpers'

test.describe('Quiz System', () => {
  test.beforeEach(async ({ page }) => {
    const user = { ...TEST_USER, email: `quiz_${Date.now()}_${Math.random().toString(36).slice(2)}@e2e.test` }
    await registerUser(page, user)
    await skipOnboarding(page)
    await page.waitForURL(/\/dashboard/, { timeout: 60000, waitUntil: 'commit' })
  })

  test('quiz page loads with public questions', async ({ page }) => {
    await page.goto('/quiz')
    await expect(page.getByText('Interview Quiz')).toBeVisible()
    await expect(page.getByText(/questions available/i)).toBeVisible()
  })

  test('questions are listed with categories', async ({ page }) => {
    await page.goto('/quiz')
    await page.waitForTimeout(2000)
    const questionItems = page.locator('.card').filter({ hasText: /behavioral|technical|hr_soft|motivational/i })
    await expect(questionItems.first()).toBeVisible({ timeout: 8000 })
  })

  test('clicking question expands answer', async ({ page }) => {
    await page.goto('/quiz')
    await page.waitForTimeout(2000)
    const firstQuestion = page.locator('.card').filter({ hasText: /tell me about yourself|critical|high/i }).first()
    await firstQuestion.click()
    await expect(page.getByText(/show sample answer/i).first()).toBeVisible({ timeout: 5000 })
  })

  test('free tier limit badge is shown', async ({ page }) => {
    await page.goto('/quiz')
    await expect(page.getByText(/100|free/i).first()).toBeVisible({ timeout: 5000 })
  })

  test('can filter by job target (empty state)', async ({ page }) => {
    await page.goto('/quiz')
    const jobSelect = page.locator('select').first()
    await expect(jobSelect).toBeVisible()
    await expect(jobSelect).toContainText('All Jobs')
  })

  test('can switch quiz mode', async ({ page }) => {
    await page.goto('/quiz')
    const modeSelect = page.locator('select').nth(1)
    await expect(modeSelect).toBeVisible()
    await modeSelect.selectOption('sequential')
    await expect(modeSelect).toHaveValue('sequential')
  })
})
