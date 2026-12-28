import { expect, test } from '@playwright/test';
import { addTodo, answered, signIn, startEditing, today, unique } from './helpers.ts';

test('a change on one device shows on another without a reload', async ({
  page,
  browser,
}, info) => {
  await signIn(page);
  // The other device: a separate browser with its own session.
  const other = await browser.newPage();
  await signIn(other);

  const text = unique('From the other device', info);
  const row = await addTodo(other, today(other), text);
  await expect(today(page).getByRole('button', { name: `Edit “${text}”` })).toBeVisible();

  await startEditing(row, text);
  await row.getByRole('button', { name: /^Highlight “/ }).click();
  await other
    .getByRole('dialog', { name: 'Highlight' })
    .getByRole('button', { name: 'Green' })
    .click();
  await expect(today(page).locator('li.todo').filter({ hasText: text })).toHaveAttribute(
    'data-highlight',
    'green',
  );

  const saved = answered(other, 'PATCH', /^\/api\/todos\//);
  await row.getByRole('button', { name: `Mark “${text}” done` }).click();
  await saved;
  await expect(today(page).getByRole('button', { name: `Mark “${text}” not done` })).toBeVisible();

  await other.close();
});

test('a remote addition is visible on returning to a cached day', async ({
  page,
  browser,
}, info) => {
  await signIn(page);
  const other = await browser.newPage();
  await signIn(other);
  for (let i = 0; i < 10; i++) {
    const loaded = answered(page, 'GET', /^\/api\/days$/);
    await page.getByRole('button', { name: 'Next day' }).click();
    await loaded;
  }
  const text = unique('Remote addition', info);
  await addTodo(other, today(other), text);
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await expect(today(page).getByText(text)).toBeVisible();
  await other.close();
});
