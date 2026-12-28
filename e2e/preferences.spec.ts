import type { ExportFile, Settings } from '@dayferry/domain';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { addDays, addTodo, answered, columns, signIn, textsOn, today, unique } from './helpers.ts';

let before: Settings;

test.beforeEach(async ({ page }) => {
  await signIn(page);
  before = (await (await page.request.get('/api/settings')).json()) as Settings;
});

// Every test shares one database: what a test changes, it puts back.
test.afterEach(async ({ page }) => {
  const res = await page.request.patch('/api/settings', { data: before });
  expect(res.status(), await res.text()).toBe(200);
});

async function openPreferences(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('menuitem', { name: 'Preferences' }).click();
  const drawer = page.getByRole('dialog', { name: 'Preferences' });
  await expect(drawer).toBeVisible();
  return drawer;
}

/** Clicks a control and waits for the settings to be saved. */
async function change(page: Page, control: Locator): Promise<void> {
  const saved = answered(page, 'PATCH', /^\/api\/settings$/);
  await control.click();
  await saved;
}

test('the look changes at once and is kept after a reload', async ({ page }, info) => {
  const day = today(page);
  const task = await addTodo(
    page,
    day,
    unique('A long task that needs several lines of text to describe what to do next', info),
  );
  const separator = () => task.evaluate((el) => getComputedStyle(el, '::after').content);
  const blankRows = () =>
    day.locator('.day__body').evaluate((el) => getComputedStyle(el, '::after').backgroundImage);
  await expect(day.locator('.day__body')).toHaveCSS('background-image', 'none');
  expect(
    await task.evaluate((el) => el.clientHeight > el.querySelector('.todo__check')!.clientHeight),
  ).toBe(true);
  expect(await task.evaluate((el) => getComputedStyle(el, '::after').height)).toBe('1px');
  expect(await separator()).not.toBe('none');
  expect(await blankRows()).toContain('repeating-linear-gradient');
  expect(
    await day.locator('.todo--new').evaluate((el) => getComputedStyle(el, '::after').content),
  ).not.toBe('none');
  const html = page.locator('html');
  const drawer = await openPreferences(page);
  const theme = before.theme === 'dark' ? 'light' : 'dark';

  await change(page, drawer.getByRole('radio', { name: theme === 'dark' ? 'Dark' : 'Light' }));
  await expect(html).toHaveAttribute('data-theme', theme);
  await change(page, drawer.getByRole('radio', { name: 'Large' }));
  await expect(html).toHaveAttribute('data-text', 'l');
  await change(page, drawer.getByRole('radio', { name: 'Roomy' }));
  await expect(html).toHaveAttribute('data-spacing', 'l');
  await change(page, drawer.getByRole('switch', { name: 'Ruled lines' }));
  await expect(drawer.getByRole('switch', { name: 'Ruled lines' })).not.toBeChecked();
  await change(page, drawer.getByRole('radio', { name: 'Blue' }));
  await expect(drawer.getByRole('radio', { name: 'Blue' })).toHaveAttribute('aria-checked', 'true');

  const accent = () =>
    html.evaluate((el) => getComputedStyle(el).getPropertyValue('--accent').trim());
  const blue = await accent();
  expect(blue).toMatch(/^#[0-9a-f]{6}$/);
  const look = async () => ({
    text: await page.evaluate(() => getComputedStyle(document.body).fontSize),
    ruled: await separator(),
    blank: await blankRows(),
  });
  const large = await look();
  expect(large).toEqual({ text: expect.stringMatching(/^1[78]px$/), ruled: 'none', blank: 'none' });

  // The look is set before the page draws, from what this device remembers.
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', theme);
  await expect(html).toHaveAttribute('data-text', 'l');
  await expect(html).toHaveAttribute('data-spacing', 'l');
  await expect(html).toHaveAttribute('data-ruled', 'false');
  expect(await accent()).toBe(blue);
  expect(await look()).toEqual(large);

  const reopened = await openPreferences(page);
  await change(page, reopened.getByRole('radio', { name: 'Orange, the default' }));
  await change(page, reopened.getByRole('radio', { name: 'Medium' }));
  expect((await look()).text).not.toBe(large.text);
});

test('the choices move with the arrow keys', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones have no keyboard.');
  const drawer = await openPreferences(page);
  const medium = drawer.getByRole('radio', { name: 'Medium' });
  if ((await medium.getAttribute('aria-checked')) !== 'true') await change(page, medium);

  await medium.focus();
  const saved = answered(page, 'PATCH', /^\/api\/settings$/);
  await page.keyboard.press('ArrowRight');
  await saved;
  const large = drawer.getByRole('radio', { name: 'Large' });
  await expect(large).toBeFocused();
  await expect(large).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-text', 'l');
  await expect(medium).toHaveAttribute('tabindex', '-1');
});

test('done to-dos can be hidden', async ({ page }, info) => {
  const open = unique('Still to do', info);
  const done = unique('Done and hidden', info);
  await addTodo(page, today(page), open);
  const doneRow = await addTodo(page, today(page), done);
  const ticked = answered(page, 'PATCH', /^\/api\/todos\//);
  await doneRow.getByRole('button', { name: `Mark “${done}” done` }).click();
  await ticked;

  const drawer = await openPreferences(page);
  await change(page, drawer.getByRole('switch', { name: 'Show done to-dos' }));
  await drawer.getByRole('button', { name: 'Close' }).click();
  let texts = await textsOn(today(page));
  expect(texts).toContain(open);
  expect(texts).not.toContain(done);

  await page.reload();
  texts = await textsOn(today(page));
  expect(texts).toContain(open);
  expect(texts).not.toContain(done);
});

test('the board can start on yesterday', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A phone shows one day, so it always starts on today.');
  const drawer = await openPreferences(page);
  await change(page, drawer.getByRole('radio', { name: '3 days' }));
  await change(page, drawer.getByRole('radio', { name: 'Yesterday' }));
  await drawer.getByRole('button', { name: 'Close' }).click();

  const now = (await today(page).getAttribute('data-day'))!;
  await expect(columns(page).first()).toHaveAttribute('data-day', addDays(now, -1));
  await expect(columns(page).nth(1)).toHaveAttribute('aria-current', 'date');
  await expect(page.getByRole('button', { name: 'Today' })).toBeDisabled();

  await page.getByRole('button', { name: 'Next day' }).click();
  await expect(columns(page).first()).toHaveAttribute('data-day', now);
  await page.getByRole('button', { name: 'Today' }).click();
  await expect(columns(page).first()).toHaveAttribute('data-day', addDays(now, -1));

  await page.reload();
  await expect(columns(page).first()).toHaveAttribute('data-day', addDays(now, -1));
});

test('everything downloads as one file', async ({ page }, info) => {
  const text = unique('In the copy', info);
  await addTodo(page, today(page), text);
  const drawer = await openPreferences(page);

  const download = page.waitForEvent('download');
  await drawer.getByRole('link', { name: 'Download a copy' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^dayferry-\d{4}-\d{2}-\d{2}\.json$/);
  const copy = JSON.parse(await readFile(await file.path(), 'utf8')) as ExportFile;
  expect(copy.app).toBe('dayferry');
  expect(copy.todos.map((t) => t.text)).toContain(text);
  expect(copy.settings.theme).toBe(before.theme);
});

test('the app can be installed', async ({ page }) => {
  const manifest = await page.request.get('/manifest.webmanifest');
  expect(manifest.status()).toBe(200);
  expect(manifest.headers()['content-type']).toMatch(/^application\/manifest\+json/);
  const { icons, display, start_url } = (await manifest.json()) as {
    icons: { src: string; sizes: string; purpose: string }[];
    display: string;
    start_url: string;
  };
  expect({ display, start_url }).toEqual({ display: 'standalone', start_url: '/' });
  expect(icons.map((i) => i.purpose).sort()).toEqual(['any', 'any', 'maskable']);

  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  for (const src of [...icons.map((i) => i.src), apple!]) {
    const res = await page.request.get(src);
    expect(res.status(), src).toBe(200);
    expect(res.headers()['content-type'], src).toBe('image/png');
  }
});

test('list styles render leading hyphens without changing the editable text', async ({
  page,
}, info) => {
  const text = unique('- Read an article', info);
  const row = await addTodo(page, today(page), text);
  const drawer = await openPreferences(page);
  for (const style of ['Circle', 'Square', 'Indent']) {
    await change(page, drawer.getByRole('radio', { name: style, exact: true }));
    await expect(row.locator('.todo__text')).toHaveAttribute('data-bullet', style.toLowerCase());
    await expect(row.locator('.todo__text')).toHaveText(text.slice(2));
  }
  await page.reload();
  await expect(row.locator('.todo__text')).toHaveAttribute('data-bullet', 'indent');
  await row.locator('.todo__edit').click();
  await expect(row.getByRole('textbox')).toHaveValue(text);
});
