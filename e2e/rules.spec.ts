import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  addDays,
  addTodo,
  answered,
  column,
  signIn,
  startEditing,
  textsOn,
  today,
  unique,
} from './helpers.ts';

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

const drawer = (page: Page) => page.getByRole('dialog', { name: 'Repeating to-dos' });
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A to-do's row on a day, by its whole text, which every test makes its own. */
const rowOn = (section: Locator, text: string) =>
  section.locator('li.todo', { hasText: new RegExp(`^${escape(text)}$`) });
/** A repeating to-do in the drawer, whose button also says what it does. */
const ruleButton = (page: Page, text: string) =>
  drawer(page).getByRole('button', { name: new RegExp(`^${escape(text)} Every`) });

/**
 * Makes a repeating to-do from the drawer and waits until the board shows its to-dos. The
 * drawer stays open.
 */
async function addRule(page: Page, text: string): Promise<void> {
  await page.getByRole('button', { name: 'Repeating to-dos' }).click();
  await drawer(page).getByRole('button', { name: 'New repeating to-do' }).click();
  const dialog = page.getByRole('dialog', { name: 'New repeating to-do' });
  await dialog.getByRole('textbox', { name: 'To-do' }).fill(text);
  await dialog.getByRole('combobox', { name: 'Of what' }).selectOption('day');
  await expect(dialog.getByText('Every day')).toBeVisible();
  const created = answered(page, 'POST', /^\/api\/rules$/);
  const reloaded = answered(page, 'GET', /^\/api\/days$/);
  await dialog.getByRole('button', { name: 'Add' }).click();
  await created;
  await reloaded;
  await expect(ruleButton(page, text)).toBeVisible();
}

/** Opens a repeating to-do from the drawer, which must be open. */
async function openRule(page: Page, text: string): Promise<Locator> {
  await ruleButton(page, text).click();
  return page.getByRole('dialog', { name: 'Change a repeating to-do' });
}

async function deleteRule(page: Page, text: string): Promise<void> {
  const dialog = await openRule(page, text);
  await dialog.getByRole('button', { name: 'Delete' }).click();
  const deleted = answered(page, 'DELETE', /^\/api\/rules\//);
  await page
    .getByRole('dialog')
    .filter({ hasText: 'Delete the repeating to-do' })
    .getByRole('button', { name: 'Delete' })
    .click();
  await deleted;
}

test('a repeating to-do comes on each of its days, and one deleted does not come back', async ({
  page,
  isMobile,
}, info) => {
  const text = unique('Water the plants', info);
  await addRule(page, text);
  await drawer(page).getByRole('button', { name: 'Close' }).click();

  const row = rowOn(today(page), text);
  await expect(row.locator('.todo__marker--repeat')).toBeVisible();
  await startEditing(row, text);
  const deleted = answered(page, 'DELETE', /^\/api\/todos\//);
  await row.getByRole('button', { name: `Delete “${text}”` }).click();
  await deleted;

  await page.reload();
  await expect(rowOn(today(page), text)).toHaveCount(0);
  const day = (await today(page).getAttribute('data-day'))!;
  if (isMobile) await page.getByRole('button', { name: 'Next day' }).click();
  await expect(rowOn(column(page, addDays(day, 1)), text)).toHaveCount(1);

  await page.getByRole('button', { name: 'Repeating to-dos' }).click();
  await deleteRule(page, text);
  await expect(ruleButton(page, text)).toHaveCount(0);
});

test.describe('on a PC', () => {
  test.skip(({ isMobile }) => isMobile, 'The phone shows a single day.');

  test('changing a repeating to-do changes its to-dos, except one changed by hand', async ({
    page,
  }, info) => {
    const text = unique('Stretch', info);
    await addRule(page, text);
    await page.keyboard.press('Escape');
    await expect(drawer(page)).toHaveCount(0);

    const day = (await today(page).getAttribute('data-day'))!;
    const tomorrow = column(page, addDays(day, 1));
    const later = column(page, addDays(day, 2));
    const mine = `${text}, gently`;
    await startEditing(rowOn(later, text), text);
    const edited = answered(page, 'PATCH', /^\/api\/todos\//);
    await later.getByRole('textbox', { name: 'To-do text' }).fill(mine);
    await page.keyboard.press('Enter');
    await edited;

    const renamed = `${text} and breathe`;
    await page.getByRole('button', { name: 'Repeating to-dos' }).click();
    const dialog = await openRule(page, text);
    await dialog.getByRole('textbox', { name: 'To-do' }).fill(renamed);
    const reloaded = answered(page, 'GET', /^\/api\/days$/);
    await dialog.getByRole('button', { name: 'Save' }).click();
    await reloaded;
    await page.keyboard.press('Escape');

    await expect(rowOn(tomorrow, renamed)).toHaveCount(1);
    await expect(rowOn(later, mine)).toHaveCount(1);
    await expect(rowOn(later, renamed)).toHaveCount(0);

    // Deleting it takes its to-dos away, but the one changed by hand stays, now an ordinary one.
    await page.getByRole('button', { name: 'Repeating to-dos' }).click();
    await deleteRule(page, renamed);
    await page.keyboard.press('Escape');
    await page.reload();
    expect(await textsOn(tomorrow)).not.toContain(renamed);
    await expect(rowOn(later, mine)).toHaveCount(1);
    await expect(rowOn(later, mine).locator('.todo__marker--repeat')).toHaveCount(0);
  });
});

test('recognises a Polish schedule in the calendar and allows a literal title', async ({
  page,
}, info) => {
  const title = unique('Spacer', info);
  const input = today(page).getByPlaceholder('Add a to-do');
  await input.fill(title + ' codziennie');
  await expect(today(page).locator('.repeat-hint')).toHaveText('Every day');
  const created = answered(page, 'POST', /^\/api\/rules$/);
  await input.press('Enter');
  await created;
  await expect(rowOn(today(page), title).locator('.todo__marker--repeat')).toBeVisible();
  await input.fill('\\' + title + ' every day');
  await input.press('Enter');
  await expect(rowOn(today(page), title + ' every day')).toBeVisible();
});

test('converts an existing task, previews dates and edits one instance', async ({ page }, info) => {
  const title = unique('Jog', info);
  const row = await addTodo(page, today(page), title);
  const open = async () => {
    await startEditing(row, title);
    await row.getByRole('button', { name: 'Open “' + title + '”' }).click();
  };
  await open();
  await page.getByRole('button', { name: 'Make repeating' }).click();
  const form = page.locator('.rule-dialog');
  await form.getByRole('button', { name: 'Weekdays' }).click();
  await form.getByRole('button', { name: 'Saturday' }).click();
  await form.getByRole('button', { name: 'Sunday' }).click();
  await expect(form.locator('time')).toHaveCount(5);
  await form.getByLabel('Shared notes').fill('Warm up');
  await form.getByRole('button', { name: 'Green', exact: true }).click();
  await form.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(row.locator('.todo__marker--repeat')).toBeVisible();
  await open();
  await page.getByRole('button', { name: 'Edit series' }).click();
  await form.getByLabel('Apply changes to').selectOption('one');
  await expect(form.getByLabel('Notes')).toHaveValue('Warm up');
  await expect(form.getByRole('button', { name: 'Green', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await form.getByRole('button', { name: 'Orange', exact: true }).click();
  await form.getByRole('textbox', { name: 'To-do' }).fill(title + ' once');
  const saved = answered(page, 'PATCH', /^\/api\/todos\//);
  await form.getByRole('button', { name: 'Save' }).click();
  await saved;
  await page.reload();
  await expect(rowOn(today(page), title + ' once')).toHaveAttribute('data-highlight', 'orange');
});

test('series browser combines search, status and next scheduled date', async ({ page }, info) => {
  const title = unique('Routine', info);
  await addRule(page, title);
  const panel = drawer(page);
  await panel.getByRole('searchbox').fill(title.toUpperCase());
  await panel.getByLabel('Sort series by').selectOption('next');
  await expect(ruleButton(page, title)).toContainText('Next scheduled date');
  await panel.getByLabel('Series status').selectOption('ended');
  await expect(panel.getByText('No matching series')).toBeVisible();
  await panel.getByLabel('Series status').selectOption('active');
  await deleteRule(page, title);
});
