import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  addDays,
  column,
  addTodo,
  answered,
  signIn,
  startEditing,
  today,
  unique,
} from './helpers.ts';

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

const details = (page: Page, text: string) =>
  page.getByRole('dialog', { name: `Details of “${text}”` });

/** Opens a to-do's details with its button, which shows while the to-do is being edited. */
async function openDetails(page: Page, row: Locator, text: string): Promise<Locator> {
  await startEditing(row, text);
  await row.getByRole('button', { name: `Open “${text}”` }).click();
  const dialog = details(page, text);
  await expect(dialog).toBeVisible();
  return dialog;
}

test('notes are written in Markdown, shown formatted, and kept', async ({ page }, info) => {
  const text = unique('Dentist', info);
  const row = await addTodo(page, today(page), text);
  let dialog = await openDetails(page, row, text);

  const notes = dialog.getByRole('textbox', { name: 'Notes' });
  await expect(notes).toBeFocused();
  const saved = answered(page, 'PATCH', /^\/api\/todos\//);
  await notes.fill('Bring the **insurance card**.\n\n- [ ] ask about the x-ray\n- [x] book it');
  await saved;
  await expect(dialog.getByText('Saved just now')).toBeVisible();

  await dialog.getByRole('radio', { name: 'Preview' }).click();
  await expect(dialog.locator('.notes strong')).toHaveText('insurance card');
  await expect(dialog.getByRole('checkbox')).toHaveCount(2);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);
  // A tap on the marker edits the to-do, as one on its text does.
  await row.locator('.todo__marker--notes').click();
  await expect(row.getByRole('textbox', { name: 'To-do text' })).toBeFocused();
  await page.keyboard.press('Escape');

  await page.reload();
  dialog = await openDetails(page, row, text);
  // Notes already written open formatted; a click on them goes back to writing.
  await expect(dialog.locator('.notes strong')).toHaveText('insurance card');
  await dialog.locator('.details__preview').click();
  await expect(dialog.getByRole('textbox', { name: 'Notes' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Close' }).click();
});

test('the text, done and delete work from the details', async ({ page }, info) => {
  const text = unique('Renew the passport', info);
  const changed = `${text} at the office`;
  const row = await addTodo(page, today(page), text);
  const dialog = await openDetails(page, row, text);

  const title = dialog.getByRole('textbox', { name: 'To-do text' });
  let saved = answered(page, 'PATCH', /^\/api\/todos\//);
  await title.fill(changed);
  await title.press('Enter');
  await saved;
  // The board is inert behind the details, so the row is found by its text, not its button.
  await expect(row.locator('.todo__text')).toHaveText(changed);

  saved = answered(page, 'PATCH', /^\/api\/todos\//);
  await details(page, changed).getByRole('button', { name: 'Mark done' }).click();
  await saved;
  await expect(row).toHaveClass(/todo--done/);

  const deleted = answered(page, 'DELETE', /^\/api\/todos\//);
  await details(page, changed).getByRole('button', { name: 'Delete' }).click();
  await deleted;
  await expect(details(page, changed)).toHaveCount(0);
  await expect(row).toHaveCount(0);

  const restored = answered(page, 'POST', /^\/api\/todos\/[^/]+\/restore$/);
  // The toast shortens a long text.
  const toast = page.locator('.toast', { hasText: `Deleted “${text.slice(0, 30)}` });
  await toast.getByRole('button', { name: 'Undo' }).click();
  await restored;
  await expect(row).toHaveCount(1);
});

test.describe('on a phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'A desktop shows the details at the side.');

  test('the details fill the screen', async ({ page }, info) => {
    const text = unique('Phone details', info);
    const row = await addTodo(page, today(page), text);
    const dialog = await openDetails(page, row, text);
    const width = page.viewportSize()!.width;
    // Once it has slid in.
    await expect.poll(async () => (await dialog.boundingBox())?.x).toBe(0);
    expect((await dialog.boundingBox())?.width).toBe(width);
    await dialog.getByRole('button', { name: 'Close' }).click();
  });
});

test('highlights can be set, cleared and undone', async ({ page }, info) => {
  const plain = await addTodo(page, today(page), unique('Plain', info));
  const text = unique('Highlight', info);
  const row = await addTodo(page, today(page), text);
  await startEditing(row, text);
  await row.getByRole('button', { name: 'Highlight “' + text + '”' }).click();
  const saved = answered(page, 'PATCH', /^\/api\/todos\//);
  await page
    .getByRole('dialog', { name: 'Highlight' })
    .getByRole('button', { name: 'Blue' })
    .click();
  await saved;
  await expect(row).toHaveAttribute('data-highlight', 'blue');
  const gap = await row.evaluate((el) => {
    const ring = el.querySelector('.todo__circle')!;
    const stripe = parseFloat(getComputedStyle(el).getPropertyValue('--stripe-width'));
    return ring.getBoundingClientRect().left - el.getBoundingClientRect().left - stripe;
  });
  expect(gap).toBeGreaterThanOrEqual(4);
  const left = (locator: Locator) => locator.evaluate((el) => el.getBoundingClientRect().left);
  const ringLeft = await left(plain.locator('.todo__circle'));
  await expect.poll(() => left(row.locator('.todo__circle'))).toBe(ringLeft);
  expect(await left(row.locator('.todo__text'))).toBe(
    await left(today(page).locator('.todo__input')),
  );
  const dialog = await openDetails(page, row, text);
  await expect(dialog.getByRole('button', { name: 'Blue' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await dialog.getByRole('button', { name: 'No highlight' }).click();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(row).not.toHaveAttribute('data-highlight');
  expect(await left(row.locator('.todo__circle'))).toBe(ringLeft);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(row).toHaveAttribute('data-highlight', 'blue');
});

test('formats selected notes and sends the task to tomorrow', async ({ page }, info) => {
  const text = unique('Format', info);
  const row = await addTodo(page, today(page), text);
  const dialog = await openDetails(page, row, text);
  const field = dialog.getByRole('textbox', { name: 'Notes' });
  await field.fill('a\nb');
  await field.press('ControlOrMeta+a');
  await dialog.getByRole('button', { name: 'Checklist' }).click();
  await expect(field).toHaveValue('- [ ] a\n- [ ] b');
  await field.fill('book');
  await field.press('ControlOrMeta+a');
  await field.press('ControlOrMeta+b');
  await expect(field).toHaveValue('**book**');
  const tomorrow = addDays((await today(page).getAttribute('data-day'))!, 1);
  const moved = answered(page, 'POST', /\/move$/);
  await dialog.getByRole('button', { name: 'Tomorrow', exact: true }).click();
  await moved;
  await expect(dialog).toHaveCount(0);
  await expect(column(page, tomorrow)).toContainText(text);
  await openDetails(page, row, text);
  await expect(dialog.locator('.notes strong')).toHaveText('book');
});
