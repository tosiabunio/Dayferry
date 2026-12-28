import { test, expect } from '@playwright/test';
import { signIn, today, unique, answered } from './helpers.ts';

test('marks holidays, adds a birthday and edits and deletes it from the board', async ({
  page,
}, info) => {
  await signIn(page);
  const name = unique('Ania', info);
  await today(page)
    .getByRole('button', { name: /Go to date/ })
    .click();
  const calendar = page.getByRole('dialog', { name: 'Go to date' });
  const date = calendar.getByLabel('Date', { exact: true });
  const current = (await today(page).getAttribute('data-day'))!;
  await date.fill('2026-04-06');
  await expect(calendar.getByText('Poniedziałek Wielkanocny')).toBeVisible();
  await date.fill(current);
  await calendar.getByRole('button', { name: 'Day labels' }).click();
  const dialog = page.getByRole('dialog', { name: 'Day labels' });
  await dialog.getByLabel('New label').fill(name);
  await dialog.getByLabel('Type').selectOption('birthday');
  await expect(dialog.getByRole('checkbox')).toBeChecked();
  const save = answered(page, 'PATCH', /^\/api\/settings$/);
  await dialog.getByRole('button', { name: 'Add', exact: true }).click();
  await save;
  await page.reload();
  const badge = today(page).locator('.day-label');
  await expect(badge).toContainText(name);
  await badge.click();
  await dialog.getByRole('button', { name: new RegExp(name) }).click();
  await dialog.getByLabel('Edit label').fill(name + ' edited');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(badge).toContainText(name + ' edited');
  await badge.click();
  await dialog.getByRole('button', { name: new RegExp(name) }).click();
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  const removed = answered(page, 'PATCH', /^\/api\/settings$/);
  await dialog.getByRole('button', { name: 'Delete label for all years' }).click();
  await removed;
  await expect(today(page)).not.toContainText(name);
});
