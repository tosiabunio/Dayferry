import { expect, test, type Page } from '@playwright/test';
import {
  addDays,
  addTodo,
  answered,
  column,
  columns,
  newTodo,
  signIn,
  textsOn,
  today,
  unique,
} from './helpers.ts';

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

test('a to-do added today is still there after a reload', async ({ page }, info) => {
  const text = unique('Buy stamps', info);
  const row = await addTodo(page, today(page), text);
  await expect(row.getByRole('button', { name: `Edit “${text}”` })).toBeVisible();

  // The line is ready for the next to-do.
  await expect(newTodo(today(page))).toBeFocused();
  await expect(newTodo(today(page))).toHaveValue('');

  await page.reload();
  await expect(today(page).getByRole('button', { name: `Edit “${text}”` })).toBeVisible();
});

test('to-dos keep the order they were added in', async ({ page }, info) => {
  const first = unique('First', info);
  const second = unique('Second', info);
  await addTodo(page, today(page), first);
  await addTodo(page, today(page), second);
  await page.reload();

  const texts = await textsOn(today(page));
  expect(texts.indexOf(first)).toBeGreaterThanOrEqual(0);
  expect(texts.indexOf(second)).toBe(texts.indexOf(first) + 1);
});

test('marking a to-do done, and not done again', async ({ page }, info) => {
  const text = unique('Water plants', info);
  const row = await addTodo(page, today(page), text);

  let saved = answered(page, 'PATCH', /^\/api\/todos\//);
  await row.getByRole('button', { name: `Mark “${text}” done` }).click();
  await saved;
  await page.reload();
  const check = row.getByRole('button', { name: `Mark “${text}” not done` });
  await expect(check).toHaveAttribute('aria-pressed', 'true');

  saved = answered(page, 'PATCH', /^\/api\/todos\//);
  await check.click();
  await saved;
  await expect(row.getByRole('button', { name: `Mark “${text}” done` })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
});

test('editing a to-do in place, and cancelling an edit', async ({ page }, info) => {
  const text = unique('Call the bank', info);
  const changed = unique('Call the dentist', info);
  const row = await addTodo(page, today(page), text);

  await row.getByRole('button', { name: `Edit “${text}”` }).click();
  const field = row.getByRole('textbox', { name: 'To-do text' });
  await expect(field).toBeFocused();
  await field.fill(changed);
  const saved = answered(page, 'PATCH', /^\/api\/todos\//);
  await field.press('Enter');
  await saved;
  await expect(field).toHaveCount(0);

  // Escape leaves the to-do as it was.
  await row.getByRole('button', { name: `Edit “${changed}”` }).click();
  await field.fill('Something else');
  await field.press('Escape');
  await expect(row.getByRole('button', { name: `Edit “${changed}”` })).toBeVisible();

  await page.reload();
  await expect(row.getByRole('button', { name: `Edit “${changed}”` })).toBeVisible();
});

test('deleting a to-do, then undoing it', async ({ page }, info) => {
  const text = unique('Return books', info);
  const row = await addTodo(page, today(page), text);

  await row.getByRole('button', { name: `Edit “${text}”` }).click();
  const deleted = answered(page, 'DELETE', /^\/api\/todos\//);
  await row.getByRole('button', { name: `Delete “${text}”` }).click();
  await deleted;
  await expect(row).toHaveCount(0);

  const toast = page.getByRole('status');
  await expect(toast).toContainText(`Deleted “${text}”`);
  const restored = answered(page, 'POST', /\/restore$/);
  await toast.getByRole('button', { name: 'Undo' }).click();
  await restored;
  await expect(row).toBeVisible();

  await page.reload();
  await expect(row).toBeVisible();
});

test('saving a to-do empty deletes it', async ({ page }, info) => {
  const text = unique('Short-lived', info);
  const row = await addTodo(page, today(page), text);

  await row.getByRole('button', { name: `Edit “${text}”` }).click();
  await row.getByRole('textbox', { name: 'To-do text' }).fill('');
  const deleted = answered(page, 'DELETE', /^\/api\/todos\//);
  await row.getByRole('textbox', { name: 'To-do text' }).press('Enter');
  await deleted;
  await expect(row).toHaveCount(0);

  await page.reload();
  await expect(newTodo(today(page))).toBeVisible();
  await expect(row).toHaveCount(0);
});

test.describe('on a desktop', () => {
  test.skip(({ isMobile }) => isMobile, 'The phone shows a single day.');

  test('the board opens on today, and moves by a day or by a screenful', async ({ page }) => {
    const first = columns(page).first();
    const day = await today(page).getAttribute('data-day');
    if (!day) throw new Error('No column is marked as today.');
    const count = await columns(page).count();
    const todayButton = page.getByRole('button', { name: 'Today', exact: true });

    await expect(first).toHaveAttribute('data-day', day);
    await expect(todayButton).toBeDisabled();

    await page.getByRole('button', { name: 'Next day' }).click();
    await expect(first).toHaveAttribute('data-day', addDays(day, 1));
    await expect(todayButton).toBeEnabled();

    await page.getByRole('button', { name: `Forward ${count} days` }).click();
    await expect(first).toHaveAttribute('data-day', addDays(day, 1 + count));

    await page.getByRole('button', { name: `Back ${count} days` }).click();
    await page.getByRole('button', { name: 'Previous day' }).click();
    await page.getByRole('button', { name: 'Previous day' }).click();
    await expect(first).toHaveAttribute('data-day', addDays(day, -1));

    await todayButton.click();
    await expect(first).toHaveAttribute('data-day', day);
    await expect(todayButton).toBeDisabled();
  });

  test('a to-do can be added on another day', async ({ page }, info) => {
    const day = await today(page).getAttribute('data-day');
    if (!day) throw new Error('No column is marked as today.');
    const tomorrow = column(page, addDays(day, 1));
    const text = unique('Pick up the parcel', info);
    await addTodo(page, tomorrow, text);

    await page.reload();
    await expect(tomorrow.getByRole('button', { name: `Edit “${text}”` })).toBeVisible();
    await expect(today(page).getByRole('button', { name: `Edit “${text}”` })).toHaveCount(0);
  });

  test('the number of days shown is remembered', async ({ page }) => {
    const choose = async (count: number) => {
      const saved = answered(page, 'PATCH', /^\/api\/settings$/);
      await page.getByRole('radio', { name: `${count} days` }).click();
      await saved;
      await expect(columns(page)).toHaveCount(count);
    };

    await choose(3);
    await page.reload();
    await expect(columns(page)).toHaveCount(3);
    await expect(page.getByRole('radio', { name: '3 days' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await choose(5);
  });

  test('the theme is remembered', async ({ page }) => {
    const html = page.locator('html');
    const before = await html.getAttribute('data-theme');
    const after = before === 'dark' ? 'light' : 'dark';
    const toggle = (theme: string) =>
      page.getByRole('button', { name: theme === 'dark' ? 'Dark theme' : 'Light theme' });

    let saved = answered(page, 'PATCH', /^\/api\/settings$/);
    await toggle(after).click();
    await saved;
    await expect(html).toHaveAttribute('data-theme', after);
    await page.reload();
    await expect(html).toHaveAttribute('data-theme', after);

    saved = answered(page, 'PATCH', /^\/api\/settings$/);
    await toggle(before ?? 'dark').click();
    await saved;
    await expect(html).toHaveAttribute('data-theme', before ?? 'dark');
  });
});

test.describe('on a phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'A desktop shows several days.');

  /** A finger drawn across the day, as pointer events, since Playwright has no touch swipe. */
  const swipe = (page: Page, dx: number, dy = 0) =>
    page.evaluate(
      ({ dx, dy }) => {
        const body = document.querySelector('.day__body');
        if (!body) throw new Error('No day is shown.');
        const at = (x: number, y: number): PointerEventInit => ({
          bubbles: true,
          cancelable: true,
          pointerId: 1,
          pointerType: 'touch',
          isPrimary: true,
          clientX: x,
          clientY: y,
        });
        body.dispatchEvent(new PointerEvent('pointerdown', at(200, 400)));
        body.dispatchEvent(new PointerEvent('pointerup', at(200 + dx, 400 + dy)));
      },
      { dx, dy },
    );

  test('one day is shown, and a swipe moves to the next or previous day', async ({ page }) => {
    const day = await today(page).getAttribute('data-day');
    if (!day) throw new Error('No column is marked as today.');
    await expect(columns(page)).toHaveCount(1);
    await expect(page.getByRole('radiogroup', { name: 'Days shown' })).toHaveCount(0);

    await swipe(page, -120);
    await expect(columns(page).first()).toHaveAttribute('data-day', addDays(day, 1));
    await expect(columns(page).first()).toContainText('Tomorrow');

    await swipe(page, 120);
    await swipe(page, 120);
    await expect(columns(page).first()).toHaveAttribute('data-day', addDays(day, -1));
    await expect(columns(page).first()).toContainText('Yesterday');

    // A mostly vertical movement is a scroll, not a swipe.
    await swipe(page, -60, 200);
    await expect(columns(page).first()).toHaveAttribute('data-day', addDays(day, -1));

    await page.getByRole('button', { name: 'Today', exact: true }).click();
    await expect(columns(page).first()).toHaveAttribute('data-day', day);
  });
});

test('multiline paste, literal duplicate and move to either end', async ({ page }, info) => {
  const section = today(page);
  const first = unique('Paste', info) + ' every day';
  const last = unique('Bottom', info);
  const input = section.getByPlaceholder('Add a to-do');
  await input.evaluate(
    (el, text) => {
      const data = new DataTransfer();
      data.setData('text/plain', text);
      el.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
      );
    },
    first + '\n\n' + last,
  );
  await page.getByRole('button', { name: 'Add tasks', exact: true }).click();
  const rows = section.locator('li.todo');
  const row = rows.filter({ hasText: first }).first();
  await expect(row.locator('.todo__marker--repeat')).toHaveCount(0);
  await row.locator('.todo__edit').press('ControlOrMeta+d');
  await expect(rows.filter({ hasText: first })).toHaveCount(2);
  for (const edge of ['top', 'bottom']) {
    const task = rows.filter({ hasText: last });
    await task.locator('.todo__edit').press('Shift+Enter');
    await page.getByRole('button', { name: 'Move to ' + edge, exact: true }).click();
    await expect(edge === 'top' ? rows.first() : rows.last()).toContainText(last);
  }
});
