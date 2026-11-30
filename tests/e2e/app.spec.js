import { test, expect } from '@playwright/test';

test('application shell loads with the main surveillance chrome', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Godseye/i);
  await expect(page.getByText('Data Layers')).toBeVisible();
  await expect(page.getByText('VISUAL_MODE_OVERRIDE')).toBeVisible();
  await expect(page.getByLabel('Natural language command')).toBeVisible();
  await expect(page.getByLabel('Open personal safety panel')).toBeVisible();
  await expect(page.getByRole('button', { name: "I'M SAFE" })).toBeVisible();
  await expect(page.getByRole('button', { name: 'GET ME OUT' })).toBeVisible();
});
