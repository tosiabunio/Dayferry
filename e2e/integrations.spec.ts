import { test, expect } from '@playwright/test';
import { signIn, today, unique, answered } from './helpers.ts';
test.beforeEach(async ({ page }) => signIn(page));
test('creates a read-only feed, saves regional preferences and disables the feed', async ({
  page,
}) => {
  const account = page.getByRole('button', { name: 'Account' });
  await account.click();
  await page.getByRole('menuitem', { name: 'Integrations' }).click();
  const drawer = page.getByRole('dialog', { name: 'Integrations' });
  await expect(drawer.getByText('Requires SMTP on the server.')).toBeVisible();
  await expect(drawer.getByText('Requires an incoming mail gateway.')).toBeVisible();
  await drawer.getByText('Create calendar link').click();
  const url = await drawer.getByLabel('Private address').inputValue();
  expect((await page.request.get(url)).status()).toBe(200);
  page.once('dialog', (dialog) => dialog.accept());
  await drawer.getByRole('button', { name: 'Disable', exact: true }).click();
  await expect(drawer.getByLabel('Private address')).toHaveCount(0);
  expect((await page.request.get(url)).status()).toBe(404);
  await page.keyboard.press('Escape');
  await account.click();
  await page.getByRole('menuitem', { name: 'Preferences' }).click();
  await page.getByText('Regional holidays').click();
  const germany = page.getByRole('combobox', { name: 'Germany' });
  const saved = answered(page, 'PATCH', /\/settings$/);
  await germany.selectOption('DE.BY');
  await saved;
  expect((await (await page.request.get('/api/settings')).json()).calendars).toContain('DE.BY');
  const restored = answered(page, 'PATCH', /\/settings$/);
  await germany.selectOption('');
  await restored;
});
test('opens capture with Q and keeps a literal title and URL', async ({ page }, info) => {
  await page.keyboard.press('q');
  const dialog = page.getByRole('dialog', { name: 'Quick capture' });
  const title = unique('Literal', info) + ' every day';
  await dialog.getByLabel('Task title').fill(title);
  await dialog.getByLabel('Notes').fill('https://example.com');
  const saved = answered(page, 'POST', /\/api\/todos$/);
  await dialog.getByRole('button', { name: 'Add task' }).click();
  await saved;
  await expect(today(page).getByText(title)).toBeVisible();
});
test.describe('installed app', () => {
  test.use({ serviceWorkers: 'allow' });
  test('shares from a POST, confirms offline and synchronizes once on reconnect', async ({
    page,
    context,
  }, info) => {
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    const title = unique('Article', info);
    await context.setOffline(true);
    try {
      await page.evaluate((title) => {
        const form = document.createElement('form');
        form.action = '/capture';
        form.method = 'post';
        for (const [name, value] of Object.entries({ title, url: 'https://example.org/article' })) {
          const field = document.createElement('input');
          field.name = name;
          field.value = value;
          form.append(field);
        }
        document.body.append(form);
        form.submit();
      }, title);
      const dialog = page.getByRole('dialog', { name: 'Quick capture' });
      await expect(dialog.getByLabel('Task title')).toHaveValue(title);
      await expect(dialog.getByLabel('Notes')).toHaveValue('https://example.org/article');
      await dialog.getByRole('button', { name: 'Add task' }).click();
      await expect(today(page).getByText(title)).toBeVisible();
      await expect(page.locator('.banner--offline')).toContainText('1 change');
    } finally {
      await context.setOffline(false);
    }
    await expect(page.locator('.banner--offline')).toHaveCount(0);
    const day = await today(page).getAttribute('data-day');
    await expect
      .poll(async () => {
        const { todos } = await (
          await page.request.get('/api/days?from=' + day + '&to=' + day)
        ).json();
        return todos
          .filter((t: { text: string }) => t.text === title)
          .map((t: { notes: string }) => t.notes);
      })
      .toEqual(['https://example.org/article']);
  });
});

test('captures into a named list and clears the previous draft after cancelling', async ({
  page,
}, info) => {
  const name = unique('Books', info);
  const tab = await (await page.request.post('/api/tabs', { data: { name } })).json();
  const list = await (
    await page.request.post('/api/lists', { data: { name, tabId: tab.id } })
  ).json();
  await page.goto('/capture#title=Discard');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.keyboard.press('q');
  const dialog = page.getByRole('dialog', { name: 'Quick capture' });
  const field = dialog.getByLabel('Task title');
  await expect(field).toHaveValue('');
  await field.fill('Save to a list');
  await dialog.getByLabel('Add to').selectOption({ label: name });
  const created = page.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().endsWith('/api/todos'),
  );
  await dialog.getByRole('button', { name: 'Add task' }).click();
  expect(await (await created).json()).toMatchObject({
    listId: list.id,
    day: null,
    text: 'Save to a list',
  });
  await page.request.delete('/api/tabs/' + tab.id);
});
