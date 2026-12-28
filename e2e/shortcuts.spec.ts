import { expect, test, type Page } from '@playwright/test';
import { addDays, addTodo, answered, columns, newTodo, signIn, today, unique } from './helpers.ts';

test.beforeEach(async ({ page }) => {
  await signIn(page);
  // The shortcuts are pressed with nothing focused, as after a click on the board.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
});

test.skip(({ isMobile }) => isMobile, 'The keyboard shortcuts are for a PC.');

const firstDay = (page: Page) => columns(page).first().getAttribute('data-day');

test('the days, today and a new to-do can be reached from the keyboard', async ({ page }, info) => {
  const start = (await firstDay(page))!;
  const shown = await columns(page).count();

  await page.keyboard.press('ArrowRight');
  await expect.poll(() => firstDay(page)).toBe(addDays(start, 1));
  await page.keyboard.press('Shift+ArrowRight');
  await expect.poll(() => firstDay(page)).toBe(addDays(start, 1 + shown));
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => firstDay(page)).toBe(addDays(start, -1));
  await page.keyboard.press('t');
  await expect.poll(() => firstDay(page)).toBe(start);

  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('n');
  await expect.poll(() => firstDay(page)).toBe(start);
  const input = newTodo(today(page));
  await expect(input).toBeFocused();
  // The key that moved the focus is not typed into the field.
  await expect(input).toHaveValue('');
  const text = unique('Typed after N', info);
  const created = answered(page, 'POST', /^\/api\/todos$/);
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  await created;
  await expect(today(page).getByRole('button', { name: `Edit “${text}”` })).toBeVisible();
});

test('search, help, the lists and the repeating to-dos open from the keyboard', async ({
  page,
}) => {
  await page.keyboard.press('/');
  const search = page.getByRole('dialog', { name: 'Search' });
  await expect(search.getByRole('combobox')).toBeFocused();
  await expect(search.getByRole('combobox')).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(search).toHaveCount(0);

  await page.keyboard.press('ControlOrMeta+k');
  await expect(search.getByRole('combobox')).toBeFocused();
  await page.keyboard.press('Escape');

  await page.keyboard.press('?');
  const help = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(help).toBeVisible();
  await expect(help.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(help).toHaveCount(0);

  let saved = answered(page, 'PATCH', /^\/api\/settings$/);
  await page.keyboard.press('l');
  await saved;
  await expect(page.getByRole('button', { name: 'Show the lists' })).toBeVisible();
  saved = answered(page, 'PATCH', /^\/api\/settings$/);
  await page.keyboard.press('l');
  await saved;
  await expect(page.getByRole('button', { name: 'Hide the lists' })).toBeVisible();

  await page.keyboard.press('r');
  const drawer = page.getByRole('dialog', { name: 'Repeating to-dos' });
  await expect(drawer.getByRole('button', { name: 'New repeating to-do' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
});

test('a to-do opens, closes, and comes back after a delete from the keyboard', async ({
  page,
}, info) => {
  const text = unique('Keyboard only', info);
  const row = await addTodo(page, today(page), text);
  const label = row.getByRole('button', { name: `Edit “${text}”` });
  await label.focus();

  await page.keyboard.press('Shift+Enter');
  const details = page.getByRole('dialog', { name: `Details of “${text}”` });
  await expect(details.getByRole('textbox', { name: 'Notes' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(details).toHaveCount(0);
  await expect(label).toBeFocused();

  // Emptying the text deletes the to-do.
  await page.keyboard.press('Enter');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Backspace');
  const deleted = answered(page, 'DELETE', /^\/api\/todos\//);
  await page.keyboard.press('Enter');
  await deleted;
  await expect(row).toHaveCount(0);

  const restored = answered(page, 'POST', /^\/api\/todos\/[^/]+\/restore$/);
  await page.keyboard.press('ControlOrMeta+z');
  await restored;
  await expect(row).toHaveCount(1);
  await expect(page.locator('.toast', { hasText: `Restored “${text}”` })).toBeVisible();
});
