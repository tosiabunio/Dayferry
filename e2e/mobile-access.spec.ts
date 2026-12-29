import { test, expect } from '@playwright/test';
import { addTodo, signIn, today, unique, columns } from './helpers.ts';

test('launch shortcuts override the previous view without changing column preferences', async ({
  page,
}) => {
  await signIn(page);
  const count = await columns(page).count();
  const manifest = await (await page.request.get('/manifest.webmanifest')).json();
  expect(manifest.shortcuts).toEqual(
    expect.arrayContaining(
      ['/capture', '/today', '/focus'].map((url) => expect.objectContaining({ url })),
    ),
  );
  await page.goto('/focus');
  await expect(page.locator('.board')).toHaveAttribute('data-focus', 'plain');
  await page.goto('/today');
  await expect(today(page)).toBeVisible();
  await expect(columns(page)).toHaveCount(1);
  await expect(page.locator('.topbar')).toBeVisible();
  await page.goto('/');
  await expect(columns(page)).toHaveCount(count);
});

test('badge and checkmark are opt-in and respect reduced motion', async ({ page }, info) => {
  await page.addInitScript(() => {
    Object.assign(navigator, {
      setAppBadge: async (n: number) => {
        document.documentElement.dataset.badge = String(n);
      },
      clearAppBadge: async () => {
        document.documentElement.dataset.badge = '0';
      },
    });
  });
  await signIn(page);
  const row = await addTodo(page, today(page), unique('Badge', info));
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-badge', '0');
  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('menuitem', { name: 'Preferences' }).click();
  await page.getByRole('switch', { name: /app icon/ }).click();
  await page.getByRole('radio', { name: 'Checkmark' }).click();
  await page.keyboard.press('Escape');
  await expect(html).toHaveAttribute('data-badge', /^[1-9]/);
  const before = Number(await html.getAttribute('data-badge'));
  await row.locator('.todo__check').click();
  await expect(page.locator('.completion-tick')).toBeVisible();
  await expect(html).toHaveAttribute('data-badge', String(before - 1));
  await expect(page.locator('.completion-tick')).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await row.locator('.todo__check').click();
  await row.locator('.todo__check').click();
  await expect(page.locator('.completion-tick')).toHaveCount(0);
});

test('the paper boat sails only for the last open task today', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.addInitScript(() => localStorage.setItem('dayferry-animation', 'boat'));
  // Isolate this view from tasks created by other tests in the same server.
  await page.route('**/api/days?*', async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({
      response,
      json: {
        ...data,
        todos: data.todos.filter((t: { text: string }) =>
          t.text.startsWith('Regatta ' + info.project.name),
        ),
      },
    });
  });
  await signIn(page);
  const a = await addTodo(page, today(page), unique('Regatta', info));
  const b = await addTodo(page, today(page), unique('Regatta', info));
  const saved = page.waitForResponse(
    (r) => r.request().method() === 'PATCH' && r.url().includes('/api/todos/'),
  );
  await a.locator('.todo__check').click();
  await saved;
  await expect(a.locator('.todo__check')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.paper-boat')).toHaveCount(0);
  await b.locator('.todo__check').press('Space');
  expect(errors).toEqual([]);
  await expect(b.locator('.todo__check')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.paper-boat svg')).toBeVisible();
  await expect(page.locator('.paper-boat')).toHaveCount(0);
});
