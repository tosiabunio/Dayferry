import { expect, test, type Page } from '@playwright/test';
import { addDays, column, signIn, today, unique } from './helpers.ts';

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

const searchDialog = (page: Page) => page.getByRole('dialog', { name: 'Search' });

async function search(page: Page, query: string) {
  await page.getByRole('button', { name: 'Search' }).click();
  const dialog = searchDialog(page);
  await dialog.getByRole('combobox', { name: 'Search to-dos and notes' }).fill(query);
  return dialog;
}

/** Makes a to-do straight through the API, on any day or list, and returns its id. */
async function create(page: Page, body: Record<string, unknown>): Promise<string> {
  const res = await page.request.post('/api/todos', { data: body });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { id: string }).id;
}

test('search finds a to-do from three months ago and goes to it', async ({ page }, info) => {
  const day = addDays((await today(page).getAttribute('data-day'))!, -91);
  const text = unique('Ask about the boiler', info);
  const id = await create(page, { day, text });

  const dialog = await search(page, text.split(' ').slice(3).join(' '));
  const result = dialog.getByRole('option', { name: new RegExp(`^${text},`) });
  await expect(result).toBeVisible();
  await expect(result).toHaveAttribute('aria-selected', 'true');
  await expect(dialog.locator('mark').first()).toBeVisible();
  await page.keyboard.press('Enter');

  await expect(dialog).toHaveCount(0);
  const row = column(page, day).locator(`li[data-id="${id}"]`);
  await expect(row).toBeVisible();
  await expect(row.locator('.todo__edit')).toBeFocused();
});

test('search looks in notes, and goes to a to-do in a list', async ({ page, isMobile }, info) => {
  const tabName = unique('Search tab', info);
  const tab = await page.request.post('/api/tabs', { data: { name: tabName } });
  const tabId = ((await tab.json()) as { id: string }).id;
  const list = await page.request.post('/api/lists', { data: { tabId, name: 'Reading' } });
  const listId = ((await list.json()) as { id: string }).id;
  const text = unique('A long book', info);
  const id = await create(page, { listId, text });
  const word = `kestrel${Math.random().toString(36).slice(2, 7)}`;
  await page.request.patch(`/api/todos/${id}`, { data: { notes: `Lent to a friend, ${word}.` } });
  await page.reload();

  const dialog = await search(page, word);
  const result = dialog.getByRole('option', { name: new RegExp(`^${text},`) });
  await expect(result).toContainText(`Lent to a friend, ${word}.`);
  await expect(dialog.getByText(`Reading · ${tabName}`)).toBeVisible();
  await result.click();

  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('tab', { name: tabName })).toHaveAttribute('aria-selected', 'true');
  const row = page.locator(`li[data-id="${id}"]`);
  await expect(row).toBeVisible();
  await expect(row.locator('.todo__edit')).toBeFocused();
  if (isMobile) await expect(page.locator('main.columns')).toBeHidden();

  await page.request.delete(`/api/tabs/${tabId}`);
});

test('search says when nothing is found', async ({ page }, info) => {
  const dialog = await search(page, unique('Nothing like this', info));
  await expect(dialog.getByText(/^Nothing found for/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('choosing a hidden completed result opens details without changing preferences', async ({
  page,
}, info) => {
  const text = unique('Finished task', info);
  const day = await today(page).getAttribute('data-day');
  const id = await create(page, { text, day });
  await page.request.patch('/api/todos/' + id, { data: { done: true } });
  await page.request.patch('/api/settings', { data: { showCompleted: false } });
  try {
    await page.reload();
    await expect(today(page)).toBeVisible();
    const dialog = await search(page, text);
    await dialog.getByRole('option').click();
    await expect(page.getByRole('dialog', { name: /Details of/ })).toBeVisible();
    expect((await (await page.request.get('/api/settings')).json()).showCompleted).toBe(false);
  } finally {
    await page.request.patch('/api/settings', { data: { showCompleted: true } });
  }
});

test('Enter cannot choose a previous result while a new query is pending', async ({
  page,
}, info) => {
  const text = unique('Old result', info);
  await create(page, { day: await today(page).getAttribute('data-day'), text });
  const dialog = await search(page, text);
  await expect(dialog.getByRole('option')).toBeVisible();
  await page.route('**/api/search?**', (route) => route.abort());
  const input = dialog.getByRole('combobox');
  await input.fill('missing-' + text);
  await input.press('Enter');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('option')).toHaveCount(0);
});
