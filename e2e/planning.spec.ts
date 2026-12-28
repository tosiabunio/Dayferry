import { test, expect, type Page } from '@playwright/test';
import {
  addDays,
  addTodo,
  answered,
  column,
  columns,
  signIn,
  startEditing,
  today,
  unique,
} from './helpers.ts';

test.beforeEach(async ({ page }) => signIn(page));
async function menu(page: Page, name: string) {
  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('menuitem', { name }).click();
}

test('calendar navigates months, leap day, direct entry and cancellation', async ({ page }) => {
  const first = columns(page).first();
  const day = await first.getAttribute('data-day');
  await first.getByRole('button', { name: /Go to date/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Go to date' });
  await dialog.getByLabel('Date', { exact: true }).fill('2028-01-17');
  await dialog.getByRole('button', { name: 'Next month' }).click();
  await dialog.getByRole('button', { name: /29 February 2028/ }).click();
  await dialog.getByRole('button', { name: 'Go', exact: true }).click();
  await expect(first).toHaveAttribute('data-day', '2028-02-29');
  await page.keyboard.press('g');
  await dialog.getByRole('button', { name: 'Previous month' }).click();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(first).toHaveAttribute('data-day', '2028-02-29');
  await page.keyboard.press('g');
  await dialog.getByLabel('Date', { exact: true }).fill(day!);
  await dialog.getByRole('button', { name: 'Go', exact: true }).click();
  await expect(first).toHaveAttribute('data-day', day!);
});

test('move to a distant date, undo, and preserve the original order after reload', async ({
  page,
}, info) => {
  const text = unique('Travel', info);
  const target = addDays((await today(page).getAttribute('data-day'))!, 45);
  const row = await addTodo(page, today(page), text);
  const index = await row.evaluate((el) => Array.from(el.parentElement!.children).indexOf(el));
  await startEditing(row, text);
  await row.getByRole('button', { name: /^Open/ }).click();
  await page.getByRole('button', { name: 'Move to date' }).click();
  const dialog = page.getByRole('dialog', { name: 'Move to date' });
  const move = dialog.getByRole('button', { name: 'Move', exact: true });
  await expect(move).toBeDisabled();
  await dialog.getByLabel('Date', { exact: true }).fill(target);
  const saved = answered(page, 'POST', /\/move$/);
  await move.click();
  await saved;
  await expect(column(page, target).getByText(text)).toBeVisible();
  const reversed = answered(page, 'POST', /\/move$/);
  await menu(page, 'Undo last change');
  await reversed;
  await expect(today(page).getByText(text)).toBeVisible();
  await page.reload();
  await expect(today(page).locator('li.todo').nth(index)).toContainText(text);
});

test('trash restores a deletion after reload', async ({ page }, info) => {
  const text = unique('Recovered', info);
  const row = await addTodo(page, today(page), text);
  await startEditing(row, text);
  const deleted = answered(page, 'DELETE', /\/api\/todos\//);
  await row.getByRole('button', { name: /^Delete/ }).click();
  await deleted;
  await page.reload();
  await menu(page, 'Trash');
  const drawer = page.getByRole('dialog', { name: 'Trash' });
  const restored = answered(page, 'POST', /\/restore$/);
  await drawer.getByRole('button', { name: 'Restore ' + text }).click();
  await restored;
  await expect(row).toBeVisible();
  await page.reload();
  await expect(row).toBeVisible();
});

test('undo edits and completion through shortcut and account menu', async ({ page }, info) => {
  const text = unique('Draft', info);
  const row = await addTodo(page, today(page), text);
  await startEditing(row, text);
  const edit = row.getByRole('textbox');
  await edit.fill(text + ' revised');
  await edit.press('Enter');
  await row.locator('.todo__check').click();
  await menu(page, 'Undo last change');
  await expect(row.locator('.todo__check')).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(row.locator('.todo__text')).toHaveText(text);
});

test('trash updates while open when another device deletes and restores', async ({
  page,
  browser,
}, info) => {
  const other = await browser.newPage();
  try {
    await signIn(other);
    const text = unique('Remote trash', info);
    const row = await addTodo(other, today(other), text);
    const url = '/api/todos/' + (await row.getAttribute('data-id'));
    await menu(page, 'Trash');
    const restore = page.getByRole('button', { name: 'Restore ' + text });
    await other.request.delete(url);
    await expect(restore).toBeVisible();
    await other.request.post(url + '/restore');
    await expect(restore).toHaveCount(0);
  } finally {
    await other.close();
  }
});

test('offline undo replays the inverse after reconnect', async ({ page, context }, info) => {
  const text = unique('Offline undo', info);
  const row = await addTodo(page, today(page), text);
  const undone = page.waitForResponse(
    (r) => r.request().method() === 'PATCH' && r.ok() && r.request().postDataJSON().done === false,
  );
  try {
    await context.setOffline(true);
    await row.locator('.todo__check').click();
    await expect(page.locator('.banner--offline')).toContainText('1 change waits');
    await menu(page, 'Undo last change');
    await expect(row.locator('.todo__check')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.banner--offline')).toContainText('2 changes wait');
  } finally {
    await context.setOffline(false);
  }
  await undone;
  await expect
    .poll(async () => {
      const day = await today(page).getAttribute('data-day');
      const res = await page.request.get('/api/days?from=' + day + '&to=' + day);
      const todos = (await res.json()).todos as { text: string; done: boolean }[];
      return todos.find((t) => t.text === text)?.done;
    })
    .toBe(false);
  await expect(page.locator('.banner--offline')).toHaveCount(0);
});

test('offline trash can restore a local deletion before either request reaches the server', async ({
  page,
  context,
}, info) => {
  const text = unique('Saved offline', info);
  const row = await addTodo(page, today(page), text);
  try {
    await context.setOffline(true);
    await startEditing(row, text);
    await row.getByRole('button', { name: /^Delete/ }).click();
    await expect(page.locator('.banner--offline')).toContainText('1 change waits');
    await menu(page, 'Trash');
    const drawer = page.getByRole('dialog', { name: 'Trash' });
    await expect(drawer.getByRole('status')).toContainText('Only recent deletions');
    await drawer.getByRole('button', { name: 'Restore ' + text }).click();
    await expect(row).toBeVisible();
    await expect(page.locator('.banner--offline')).toContainText('2 changes wait');
    const saved = answered(page, 'POST', /\/restore$/);
    await context.setOffline(false);
    await saved;
    await page.reload();
    await expect(row).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});
