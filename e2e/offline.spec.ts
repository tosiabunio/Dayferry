import type { Todo } from '@dayferry/domain';
import { expect, test, type Page } from '@playwright/test';
import { addTodo, answered, signIn, startEditing, textsOn, today, unique } from './helpers.ts';

// These tests need the service worker, which keeps the app's files for opening offline.
test.use({ serviceWorkers: 'allow' });

const banner = (page: Page) => page.locator('.banner--offline');

test.beforeEach(async ({ page }) => {
  await signIn(page);
  // The service worker has kept the app's files once it controls the page.
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
});

test.afterEach(async ({ context }) => {
  await context.setOffline(false);
});

/** The to-dos the server has on today, by text. */
async function onServer(page: Page): Promise<Map<string, Todo>> {
  const day = await today(page).getAttribute('data-day');
  const res = await page.request.get(`/api/days?from=${day}&to=${day}`);
  const { todos } = (await res.json()) as { todos: Todo[] };
  return new Map(todos.map((t) => [t.text, t]));
}

test('changes made offline wait on the device, even over a reload, and are saved once back', async ({
  page,
  context,
}, info) => {
  const ticked = unique('Ticked offline', info);
  const added = unique('Added offline', info);
  const row = await addTodo(page, today(page), ticked);

  await context.setOffline(true);
  await row.getByRole('button', { name: `Mark “${ticked}” done` }).click();
  await expect(banner(page)).toContainText('1 change waits on this device');
  const input = today(page).getByPlaceholder('Add a to-do');
  await input.fill(added);
  await input.press('Enter');
  await expect(banner(page)).toContainText('2 changes wait on this device');
  expect(await textsOn(today(page))).toEqual(expect.arrayContaining([ticked, added]));

  // The app opens without the server, showing the board as this device last saw it.
  await page.reload();
  await expect(banner(page)).toContainText('2 changes wait on this device');
  expect(await textsOn(today(page))).toEqual(expect.arrayContaining([ticked, added]));
  await expect(page.getByRole('button', { name: `Mark “${ticked}” not done` })).toBeVisible();
  expect((await onServer(page)).has(added)).toBe(false);

  const saved = answered(page, 'POST', /^\/api\/todos$/);
  await context.setOffline(false);
  await saved;
  await expect(banner(page)).toHaveCount(0);
  const server = await onServer(page);
  expect(server.get(ticked)?.done).toBe(true);
  expect(server.has(added)).toBe(true);
});

test('offline, a day the device does not have says so, and search looks on the device', async ({
  page,
  context,
}, info) => {
  const word = unique('Quokka', info).replace(/ /g, '');
  await addTodo(page, today(page), `Note about ${word}`);
  await context.setOffline(true);

  // Far enough ahead, the days were never loaded.
  const missing = page.getByText('Not on this device. It shows once you are online.').first();
  for (let i = 0; i < 25 && !(await missing.isVisible()); i++)
    await page.getByRole('button', { name: 'Next day' }).click();
  await expect(missing).toBeVisible();
  await expect(banner(page)).toContainText('Showing the board as this device last saw it');

  await page.getByRole('button', { name: 'Search' }).click();
  const dialog = page.getByRole('dialog', { name: 'Search' });
  await dialog.getByRole('combobox').fill(word);
  await expect(dialog.getByRole('option', { name: new RegExp(word) })).toBeVisible();
  await expect(dialog.getByText('Offline: found among what this device has.')).toBeVisible();
});

test('sign out cannot discard pending work, including in another tab', async ({
  page,
  context,
}, info) => {
  const other = await context.newPage();
  await other.goto('/');
  await expect(today(other)).toBeVisible();
  await context.setOffline(true);
  const text = unique('Retain', info);
  const input = today(page).getByPlaceholder('Add a to-do');
  await input.fill(text);
  await input.press('Enter');
  await expect(banner(page)).toContainText('1 change waits');
  for (const tab of [page, other]) {
    await tab.getByRole('button', { name: 'Account' }).click();
    await tab.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(tab.getByText(/Sync all tabs/)).toBeVisible();
  }
  await other.close();
  const saved = answered(page, 'POST', /^\/api\/todos$/);
  await context.setOffline(false);
  await saved;
  expect((await onServer(page)).has(text)).toBe(true);
});

test('failed sign out leaves saving enabled', async ({ page }, info) => {
  await page.route('**/api/auth/sign-out', (route) => route.fulfill({ status: 503 }));
  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page.getByText(/Sign out failed/)).toBeVisible();
  const text = unique('Still saving', info);
  await addTodo(page, today(page), text);
  expect((await onServer(page)).has(text)).toBe(true);
});

test('retry after a lost creation response leaves exactly one task', async ({ page }, info) => {
  const text = unique('Lost reply', info);
  await page.route(
    '**/api/todos',
    async (route) => {
      const committed = await route.fetch();
      expect(committed.status()).toBe(201);
      await route.fulfill({ status: 500, json: { message: 'No confirmation' } });
    },
    { times: 1 },
  );
  const input = today(page).getByPlaceholder('Add a to-do');
  await input.fill(text);
  await input.press('Enter');
  await expect(banner(page)).toContainText('1 change waits');
  const retry = page.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().endsWith('/api/todos') && r.status() === 200,
  );
  await banner(page).getByRole('button', { name: 'Try now' }).click();
  await retry;
  await expect(banner(page)).toHaveCount(0);
  await page.reload();
  await expect(today(page).getByText(text)).toHaveCount(1);
});

test('an offline day label survives restart and merges with another device', async ({
  page,
  context,
  browser,
}, info) => {
  const other = await browser.newPage();
  await signIn(other);
  const local = unique('Offline label', info),
    remote = unique('Remote label', info);
  const date = (await today(page).getAttribute('data-day'))!;
  const remoteId = crypto.randomUUID();
  try {
    await context.setOffline(true);
    await today(page)
      .getByRole('button', { name: /Go to date/ })
      .click();
    await page.getByRole('button', { name: 'Day labels', exact: true }).click();
    const form = page.getByRole('dialog', { name: 'Day labels' });
    await form.getByLabel('New label').fill(local);
    await form.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(banner(page)).toContainText('1 change waits on this device');
    await page.reload();
    await expect(today(page).locator('.day-label')).toContainText(local);
    const changed = await other.request.patch('/api/settings', {
      data: {
        labelChange: {
          id: remoteId,
          value: { date, title: remote, yearly: false, kind: 'custom' },
        },
      },
    });
    expect(changed.ok()).toBe(true);
    const saved = answered(page, 'PATCH', /^\/api\/settings$/);
    await context.setOffline(false);
    await saved;
    for (const device of [page, other]) {
      await expect(today(device).locator('.day-label')).toContainText(remote);
      await expect(today(device).locator('.day-label')).toContainText(local);
    }
  } finally {
    await context.setOffline(false);
    const labels = (await (await other.request.get('/api/settings')).json()).dayLabels as Record<
      string,
      { title: string }
    >;
    for (const [id, label] of Object.entries(labels)) {
      if (label.title === local || label.title === remote)
        await other.request.patch('/api/settings', { data: { labelChange: { id, value: null } } });
    }
    await other.close();
  }
});

test('persists an offline highlight through reload and replay', async ({ page, context }, info) => {
  const text = unique('Offline color', info);
  const row = await addTodo(page, today(page), text);
  await context.setOffline(true);
  await startEditing(row, text);
  await row.getByRole('button', { name: 'Open “' + text + '”' }).click();
  await page.getByRole('button', { name: 'Purple', exact: true }).click();
  await expect(banner(page)).toContainText('1 change waits on this device');
  await page.reload();
  await expect(
    today(page).locator('[data-highlight="purple"]').filter({ hasText: text }),
  ).toBeVisible();
  await context.setOffline(false);
  await expect.poll(async () => (await onServer(page)).get(text)?.highlight).toBe('purple');
});

test('focus timer and checklist edits survive offline reload and replay', async ({
  page,
  context,
}, info) => {
  const text = unique('Focus offline', info);
  const row = await addTodo(page, today(page), text);
  await startEditing(row, text);
  await row.getByRole('button', { name: /^Open/ }).click();
  const dialog = page.locator('.details');
  const saved = answered(page, 'PATCH', /^\/api\/todos\//);
  await dialog.getByRole('textbox', { name: 'Notes' }).fill('- [ ] Supplies');
  await dialog.getByRole('radio', { name: 'Preview' }).click();
  await saved;
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.keyboard.press('f');
  await context.setOffline(true);
  await row.getByRole('button', { name: /^Checklist for/ }).click();
  await row.getByRole('checkbox', { name: 'Supplies' }).check();
  await expect(banner(page)).toContainText('1 change waits');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.reload();
  await expect(row.locator('.todo__progress')).toHaveText('1/1');
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await context.setOffline(false);
  await expect.poll(async () => (await onServer(page)).get(text)?.notes).toBe('- [x] Supplies');
});

test('offline item rename cannot overwrite a newer checklist from another device', async ({
  page,
  context,
}, info) => {
  const title = unique('Device conflict', info);
  const row = await addTodo(page, today(page), title);
  const id = await row.getAttribute('data-id');
  await row.locator('.todo__edit').press('Shift+Enter');
  const dialog = page.locator('.details');
  const saved = answered(page, 'PATCH', /^\/api\/todos\//);
  await dialog.getByRole('textbox', { name: 'Notes' }).fill('- [ ] First');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await saved;
  await context.setOffline(true);
  await row.locator('.checklist-toggle').click();
  await row.getByRole('button', { name: 'Edit item 1' }).click();
  const field = row.getByLabel('Checklist item');
  await field.fill('Local');
  await field.press('Enter');
  await expect(banner(page)).toContainText('1 change waits');
  const response = await page.request.patch('/api/todos/' + id, {
    data: { notes: '- [ ] Remote' },
  });
  expect(response.ok()).toBe(true);
  await context.setOffline(false);
  await expect(row.getByText('Remote')).toBeVisible();
  await expect.poll(async () => (await onServer(page)).get(title)?.notes).toBe('- [ ] Remote');
});

test('Alt+Enter keeps a new task first across offline reload and sync', async ({
  page,
  context,
}, info) => {
  await addTodo(page, today(page), unique('Existing', info));
  const text = unique('Offline first', info);
  await context.setOffline(true);
  const input = today(page).getByPlaceholder('Add a to-do');
  await input.fill(text);
  await input.press('Alt+Enter');
  await expect(banner(page)).toContainText('1 change waits');
  await page.goto('/today');
  await expect(today(page).locator('li.todo').first()).toContainText(text);
  const saved = answered(page, 'POST', /^\/api\/todos$/);
  await context.setOffline(false);
  await saved;
  await expect(banner(page)).toHaveCount(0);
  expect([...(await onServer(page)).keys()][0]).toBe(text);
});
