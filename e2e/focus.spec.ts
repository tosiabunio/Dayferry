import { test, expect, type Page, type Locator } from '@playwright/test';
import { addDays, addTodo, today, signIn, startEditing, unique, answered } from './helpers.ts';
import sharp from 'sharp';

test.beforeEach(async ({ page }) => signIn(page));
const button = (page: Page | Locator, name: string) =>
  page.getByRole('button', { name, exact: true });
async function details(page: Page, row: Locator) {
  await startEditing(row, /^Edit/);
  await row.getByRole('button', { name: /^Open/ }).click();
  return page.locator('.details');
}
test('focus restores the previous day and preserves the timer across reloads', async ({ page }) => {
  await button(page, 'Next day').click();
  const day = await page.locator('section[data-day]').first().getAttribute('data-day');
  await page.keyboard.press('f');
  await expect(page.locator('main .day')).toHaveCount(1);
  await expect(today(page)).toBeVisible();
  await expect(page.locator('.lists')).toHaveCount(0);
  await button(page, 'Focus settings').click();
  await page.getByLabel('Background').selectOption('sea');
  await page.getByLabel('Hide completed').check();
  await page.keyboard.press('Escape');
  await expect(page.locator('section[data-day]').first()).toHaveAttribute('data-day', day!);
  await page.keyboard.press('f');
  await page.getByLabel('Custom minutes').fill('1');
  await button(page, 'Start').click();
  await expect(page).toHaveTitle(/· Dayferry/);
  await button(page, 'Pause').click();
  await page.reload();
  await expect(button(page, 'Resume')).toBeVisible();
  await expect(page.locator('.board')).toHaveAttribute('data-focus', 'sea');
  await page.clock.install();
  await button(page, 'Resume').click();
  await page.clock.fastForward(62000);
  await expect(page.getByText('Session finished')).toBeVisible();
  await button(page, '5 min break').click();
  await expect(page.getByRole('timer')).toHaveText(/05:00|04:59/);
  await button(page, 'Reset timer').click();
  await expect(page).toHaveTitle('Dayferry');
});
test('checking an item updates progress, keeps the task open and supports undo', async ({
  page,
}, info) => {
  const row = await addTodo(page, today(page), unique('Checklist', info));
  const dialog = await details(page, row);
  await dialog.getByRole('textbox', { name: 'Notes' }).fill('- [x] First\n- [ ] Second');
  await dialog.getByRole('radio', { name: 'Preview' }).click();
  await expect(row.locator('.todo__progress')).toHaveText('1/2');
  await dialog.getByRole('checkbox', { name: 'Second' }).check();
  await expect(row.locator('.todo__progress')).toHaveText('2/2');
  await expect(dialog.getByRole('checkbox', { name: 'Second' })).toBeChecked();
  await button(dialog, 'Close').click();
  await expect(row.locator('.todo__check')).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(row.locator('.todo__progress')).toHaveText('1/2');
});
test('upload, enlarge and delete an image in a note', async ({ page }, info) => {
  const row = await addTodo(page, today(page), unique('Picture', info));
  const dialog = await details(page, row);
  const buffer = await sharp({
    create: { width: 2300, height: 1200, channels: 3, background: '#43908c' },
  })
    .png()
    .toBuffer();
  await dialog
    .locator('input[type=file]')
    .setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer });
  const thumb = dialog.locator('.attachment img');
  await expect.poll(() => thumb.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(240);
  await button(dialog, 'Enlarge image').click();
  const full = page.locator('.image-preview img');
  await expect.poll(() => full.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1920);
  await page.keyboard.press('Escape');
  await button(dialog, 'Remove image').click();
  await button(page.locator('.confirm__actions'), 'Remove image').click();
  await expect(thumb).toHaveCount(0);
});
test('skip one occurrence and reset a checklist without altering the template', async ({
  page,
}, info) => {
  const text = unique('Routine', info);
  const day = await today(page).getAttribute('data-day');
  const result = await page.request.post('/api/rules', {
    data: { text, startDate: day, every: 1, unit: 'day', notes: '- [x] Walk' },
  });
  const id = (await result.json()).id;
  await page.reload();
  const row = today(page).locator('li.todo').filter({ hasText: text });
  const dialog = await details(page, row);
  await button(dialog, 'Reset checklist').click();
  await expect(row.locator('.todo__progress')).toHaveText('0/1');
  const saved = answered(page, 'DELETE', /^\/api\/todos\//);
  await button(dialog, 'Skip this occurrence').click();
  await saved;
  await page.reload();
  await expect(today(page)).toBeVisible();
  await expect(row).toHaveCount(0);
  const rules = await (await page.request.get('/api/rules')).json();
  expect(rules).toContainEqual(expect.objectContaining({ id, notes: '- [x] Walk' }));
});

test('earlier notes can be appended when two occurrences share a day', async ({ page }, info) => {
  const text = unique('Sketch', info);
  const day = (await today(page).getAttribute('data-day'))!;
  const next = addDays(day, 1);
  const rule = await page.request.post('/api/rules', {
    data: { text, startDate: day, every: 1, unit: 'day', endDate: next, notes: 'Base' },
  });
  const id = (await rule.json()).id;
  const { todos } = (await (
    await page.request.get('/api/days?from=' + day + '&to=' + next)
  ).json()) as { todos: { id: string; ruleId: string; occurrence: string }[] };
  const earlier = todos.find((t) => t.ruleId === id && t.occurrence === day)!;
  const later = todos.find((t) => t.ruleId === id && t.occurrence === next)!;
  await page.request.patch('/api/todos/' + earlier.id, { data: { notes: 'From yesterday' } });
  await page.request.post('/api/todos/' + earlier.id + '/move', {
    data: { day: next, after: null },
  });
  await page.reload();
  await button(page, 'Next day').click();
  const old = page.locator('li[data-id="' + earlier.id + '"]');
  await expect(old.locator('.todo__progress')).toBeVisible();
  const dialog = await details(page, page.locator('li[data-id="' + later.id + '"]'));
  await dialog.getByText(/Earlier occurrence/).click();
  await button(dialog, 'Append earlier notes').click();
  await expect(dialog.locator('.notes')).toContainText('From yesterday');
  await expect(dialog.locator('.notes')).toContainText('Base');
  await expect(button(dialog, 'Append earlier notes')).toHaveCount(0);
});
test('pasting and dropping image files adds attachments, preserving note text', async ({
  page,
}, info) => {
  const row = await addTodo(page, today(page), unique('Paste', info));
  const dialog = await details(page, row);
  const notes = dialog.getByRole('textbox', { name: 'Notes' });
  await notes.fill('Preserve this');
  for (const action of ['paste', 'drop']) {
    await notes.evaluate((el, action) => {
      const canvas = document.createElement('canvas');
      canvas.width = 12;
      canvas.height = 12;
      const data = Uint8Array.from(atob(canvas.toDataURL().split(',')[1]!), (c) => c.charCodeAt(0));
      const files = new DataTransfer();
      files.items.add(new File([data], 'clip.png', { type: 'image/png' }));
      el.dispatchEvent(
        action === 'paste'
          ? new ClipboardEvent('paste', { bubbles: true, clipboardData: files })
          : new DragEvent('drop', { bubbles: true, dataTransfer: files }),
      );
    }, action);
    await expect(dialog.locator('.attachment img')).toHaveCount(action === 'paste' ? 1 : 2);
  }
  await expect(notes).toHaveValue('Preserve this');
});

test('the progress button toggles an inline checklist without editing the title', async ({
  page,
}, info) => {
  const row = await addTodo(page, today(page), unique('Pack the bag', info));
  const dialog = await details(page, row);
  await dialog
    .getByRole('textbox', { name: 'Notes' })
    .fill('Notes\n- [ ] **Charger**\n- [x] Laptop');
  await button(dialog, 'Close').click();
  const toggle = row.getByRole('button', { name: /^Checklist for/ });
  await expect(toggle).toHaveText('1/2');
  await toggle.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  const position = await toggle.evaluate(
    (el) => el.getBoundingClientRect().top - el.closest('li')!.getBoundingClientRect().top,
  );
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(
    await toggle.evaluate(
      (el) => el.getBoundingClientRect().top - el.closest('li')!.getBoundingClientRect().top,
    ),
  ).toBeCloseTo(position);
  await expect(row.locator('.todo__field')).toHaveCount(0);
  const box = row.getByRole('checkbox', { name: 'Charger' });
  await row.getByText('Charger', { exact: true }).click();
  await expect(box).toBeChecked();
  await expect(toggle).toHaveText('2/2');
  await expect(row.locator('.todo__check')).toHaveAttribute('aria-pressed', 'false');
  await box.uncheck();
  await expect(toggle).toHaveText('1/2');
  await toggle.click();
  await expect(box).toHaveCount(0);
  await toggle.press('Enter');
  await box.press('Space');
  await expect(toggle).toHaveText('2/2');
  await box.press('Escape');
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(toggle).toHaveText('1/2');
  await details(page, row);
  await dialog.getByRole('radio', { name: 'Write' }).click();
  await expect(dialog.getByRole('textbox', { name: 'Notes' })).toHaveValue(
    'Notes\n- [ ] **Charger**\n- [x] Laptop',
  );
});

test('inline add, edit, reorder, undo, delete and remember checklist', async ({ page }, info) => {
  const row = await addTodo(page, today(page), unique('Garden', info));
  const dialog = await details(page, row);
  await dialog.getByRole('textbox', { name: 'Notes' }).fill('## Plants\n- [ ] Basil\n- [x] Mint');
  await button(dialog, 'Close').click();
  await button(page, 'Account').click();
  await page.getByRole('menuitem', { name: 'Preferences' }).click();
  await page.getByRole('switch', { name: /Remember expanded/ }).click();
  await page.keyboard.press('Escape');
  await row.locator('.checklist-toggle').click();
  await row.locator('.item-add').click();
  const field = row.getByLabel('Checklist item', { exact: true });
  await field.fill('Thyme');
  await field.press('Enter');
  await field.press('Escape');
  await expect(row.locator('.checklist-toggle')).toHaveText('1/3');
  await button(row, 'Edit item 3').click();
  await field.fill('Dill');
  await field.press('Enter');
  await button(row, 'Move item 3').press('Alt+ArrowUp');
  const labels = row.locator('.check-item label');
  await expect(labels).toHaveText(['Basil', 'Dill', 'Mint']);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(labels).toHaveText(['Basil', 'Mint', 'Dill']);
  await button(row, 'Edit item 2').click();
  const saved = answered(page, 'PATCH', /^\/api\/todos\//);
  await button(row, 'Delete item').click();
  await saved;
  await expect(labels).toHaveText(['Basil', 'Dill']);
  await page.keyboard.press('f');
  await expect(row.locator('.checklist-toggle')).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('f');
  await expect(labels).toHaveText(['Basil', 'Dill']);
  await page.reload();
  await expect(labels).toHaveText(['Basil', 'Dill']);
});
test('timer links a task, cycles automatically and releases a completed task', async ({
  page,
}, info) => {
  const title = unique('Draw', info);
  const row = await addTodo(page, today(page), title);
  await page.keyboard.press('Escape');
  await page.keyboard.press('f');
  await button(page, 'Focus settings').click();
  await page.getByLabel('Focus task').selectOption({ label: title });
  await expect(row).toHaveAttribute('data-current', 'true');
  await page.getByLabel('Automatic cycles').check();
  await page.getByLabel('Short break (min)').fill('2');
  await button(page, 'Focus settings').click();
  await page.getByLabel('Custom minutes').fill('1');
  await page.clock.install();
  await button(page, 'Start').click();
  await page.clock.fastForward(62000);
  await expect(page.getByText('Sessions: 1')).toBeVisible();
  await expect(page.getByRole('timer')).toHaveText(/02:00|01:59/);
  await page.clock.fastForward(121000);
  await expect(page.getByRole('timer')).toHaveText(/01:00|00:59/);
  await row.locator('.todo__check').click();
  await expect(row).not.toHaveAttribute('data-current', 'true');
});
test('previous notes on different days, reusable template and shortcut to series', async ({
  page,
}, info) => {
  const text = unique('Routine notes', info);
  const day = (await today(page).getAttribute('data-day'))!;
  const next = addDays(day, 1);
  await page.request.post('/api/rules', {
    data: { text, startDate: day, endDate: addDays(day, 3), unit: 'day', every: 1, notes: 'Base' },
  });
  await page.reload();
  const first = today(page).locator('li.todo').filter({ hasText: text });
  await first.locator('.todo__marker--repeat').click();
  await expect(page.locator('.rule-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.request.patch('/api/todos/' + (await first.getAttribute('data-id')), {
    data: { notes: 'Bring pencils', done: true },
  });
  await page.reload();
  await button(page, 'Next day').click();
  const row = page.locator('section[data-day="' + next + '"] li.todo').filter({ hasText: text });
  const dialog = await details(page, row);
  await dialog.getByText(/Earlier occurrence/).click();
  await button(dialog, 'Append earlier notes').click();
  await expect(dialog.getByText('Bring pencils', { exact: false }).first()).toBeVisible();
  page.once('dialog', (d) => void d.accept());
  const saved = answered(page, 'PATCH', /^\/api\/rules\//);
  await button(dialog, 'Use notes for future occurrences').click();
  await saved;
  const result = await page.request.get('/api/rules');
  expect(await result.json()).toContainEqual(
    expect.objectContaining({ text, notes: 'Base\n\nBring pencils', startDate: next }),
  );
});
