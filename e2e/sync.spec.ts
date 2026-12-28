import { randomUUID } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';
import { signIn, today, unique, newTodo } from './helpers.ts';

async function openSync(page: Page) {
  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('menuitem', { name: 'Sync and import' }).click();
  return page.getByRole('dialog', { name: 'Sync and import' });
}

test('preview, cancel and confirm a JSON import', async ({ page }, info) => {
  await signIn(page);
  const text = unique('Imported', info);
  const day = await today(page).getAttribute('data-day');
  const file = await (await page.request.get('/api/export')).json();
  const now = new Date().toISOString();
  const backup = {
    ...file,
    tabs: [],
    rules: [],
    lists: [],
    todos: [
      {
        id: randomUUID(),
        text,
        day,
        listId: null,
        done: false,
        doneAt: null,
        deletedAt: null,
        notes: '',
        ruleId: null,
        occurrence: null,
        createdAt: now,
        updatedAt: now,
        position: 'a0',
      },
    ],
  };
  const drawer = await openSync(page);
  const input = drawer.getByLabel('Dayferry JSON backup');
  const upload = async (data: string) => {
    await input.setInputFiles({
      name: 'tasks.json',
      mimeType: 'application/json',
      buffer: Buffer.from(data),
    });
    await drawer.getByRole('button', { name: 'Preview import' }).click();
  };
  await upload('{');
  await expect(drawer.getByRole('alert')).toHaveText('Invalid JSON file.');
  await upload(JSON.stringify(backup));
  await expect(drawer.getByText('Import preview')).toBeVisible();
  await drawer.getByRole('button', { name: 'Close' }).click();
  expect(
    (await (await page.request.get('/api/search?q=' + encodeURIComponent(text))).json()).todos,
  ).toHaveLength(0);
  await openSync(page);
  await upload(JSON.stringify(backup));
  await drawer.getByRole('button', { name: 'Confirm import' }).click();
  await expect(drawer.getByText('Import complete.')).toBeVisible();
  await drawer.getByRole('button', { name: 'Close' }).click();
  await expect(today(page).getByText(text, { exact: true })).toHaveCount(1);
});

test('manual sync retries a failed write and remembers the last confirmed save', async ({
  page,
}, info) => {
  await signIn(page);
  await page.route('**/api/todos', (route) => route.abort());
  await newTodo(today(page)).fill(unique('Pending', info));
  await newTodo(today(page)).press('Enter');
  const drawer = await openSync(page);
  await expect(drawer.getByText('1 pending change in this tab')).toBeVisible();
  await page.unroute('**/api/todos');
  await drawer.getByRole('button', { name: 'Sync now' }).click();
  await expect(drawer.getByText('Sync complete.')).toBeVisible();
  await expect(drawer.getByText('0 pending changes in this tab')).toBeVisible();
  const saved = await drawer.locator('time').getAttribute('datetime');
  expect(saved).toBeTruthy();
  await page.reload();
  await openSync(page);
  await expect(drawer.locator('time')).toHaveAttribute('datetime', saved!);
});

test('downloads a CSV file from the sync panel', async ({ page }) => {
  await signIn(page);
  const drawer = await openSync(page);
  const pending = page.waitForEvent('download');
  await drawer.getByRole('link', { name: 'Download CSV' }).click();
  const file = await pending;
  expect(file.suggestedFilename()).toMatch(/^dayferry-\d{4}-\d{2}-\d{2}\.csv$/);
  expect(await file.failure()).toBeNull();
});
