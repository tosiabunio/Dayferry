import { expect, test } from '@playwright/test';

test('signing in, staying signed in across a reload, and signing out', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Dayferry');
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute(
    'content',
    'Dayferry',
  );
  const manifest = await page.request.get('/manifest.webmanifest');
  expect(await manifest.json()).toMatchObject({
    name: 'Dayferry',
    short_name: 'Dayferry',
    id: '/',
    share_target: { action: '/capture', method: 'POST' },
  });

  await expect(page.getByRole('heading', { name: 'Dayferry' })).toBeVisible();
  // Google is not configured in tests; the development sign-in stands in for it.
  await expect(page.getByRole('link', { name: 'Sign in with Google' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Sign in for development' }).click();
  await expect(page.locator('section[aria-current="date"]')).toBeVisible();

  await expect(page.locator('.wordmark')).toHaveText('Dayferry');
  await page.reload();
  await expect(page.locator('section[aria-current="date"]')).toBeVisible();

  await page.getByRole('button', { name: 'Account' }).click();
  const menu = page.getByRole('menu');
  await expect(menu).toContainText('owner@example.com');
  await expect(menu.getByText(/^Dayferry 1\.4\.\d{3,}$/)).toBeVisible();
  await menu.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in for development' })).toBeVisible();

  // The session is gone on the server too.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Sign in for development' })).toBeVisible();
});

test('a refused sign-in is explained once', async ({ page }) => {
  await page.goto('/?auth_error=refused');
  await expect(page.getByRole('alert')).toHaveText(/not allowed/);
  await expect(page).toHaveURL(/\/$/);
  await page.reload();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('any page address opens the app', async ({ page }) => {
  await page.goto('/some/deep/link');
  await expect(page.getByRole('heading', { name: 'Dayferry' })).toBeVisible();
});

test('the API refuses a stranger', async ({ request }) => {
  const res = await request.get('/api/anything');
  expect(res.status()).toBe(401);
});

test('the Dayferry header fits on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in for development' }).click();
  await expect(page.getByRole('button', { name: 'Account' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const header = page.locator('.topbar');
  expect(await header.evaluate((bar) => bar.scrollWidth <= bar.clientWidth)).toBe(true);
});
