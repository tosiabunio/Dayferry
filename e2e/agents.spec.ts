import { expect, test } from '@playwright/test';
import { signIn, unique } from './helpers.ts';

test('create a read token, inspect activity and revoke access', async ({ page }, info) => {
  await signIn(page);
  const name = unique('Assistant', info);
  const open = async () => {
    await page.getByRole('button', { name: 'Account' }).click();
    await page.getByRole('menuitem', { name: 'AI agents' }).click();
  };
  await open();
  const panel = page.getByRole('dialog', { name: 'AI agents' });
  await expect(panel.getByRole('combobox', { name: 'Access' })).toHaveValue('read');
  await expect(panel.getByRole('combobox', { name: 'Expires in' })).toHaveValue('30');
  await panel.getByLabel('Agent name').fill(name);
  await panel.getByRole('button', { name: 'Create token' }).click();
  const secret = panel.getByLabel('New agent token');
  await expect(secret).toBeVisible();
  const token = await secret.inputValue();
  const headers = { authorization: 'Bearer ' + token };
  expect((await page.request.get('/api/agent/calendar', { headers })).status()).toBe(200);
  expect(
    (
      await page.request.post('/api/todos', {
        headers,
        data: { day: '2026-12-08', text: 'Unauthorized' },
      })
    ).status(),
  ).toBe(403);
  await panel.getByRole('button', { name: 'Done' }).click();
  await expect(secret).toHaveCount(0);
  await panel.getByRole('button', { name: 'Close' }).click();
  await open();
  await expect(panel.getByLabel('New agent token')).toHaveCount(0);
  const rows = panel.locator('.agents__row').filter({ hasText: name });
  await expect(rows.filter({ hasText: 'calendar' })).toContainText('OK (200)');
  await expect(rows.filter({ hasText: 'create task' })).toContainText('Failed (403)');
  await rows.getByRole('button', { name: 'Revoke' }).click();
  await page
    .getByRole('dialog', { name: /Revoke access/ })
    .getByRole('button', { name: 'Revoke' })
    .click();
  await expect(rows.filter({ hasText: 'Revoked' })).toHaveCount(1);
  expect((await page.request.get('/api/agent/calendar', { headers })).status()).toBe(401);
});
