import AxeBuilder from '@axe-core/playwright';
import type { Settings } from '@dayferry/domain';
import { expect, test, type Page } from '@playwright/test';
import { addTodo, answered, signIn, startEditing, today, unique } from './helpers.ts';

/** Checks what is on the screen against WCAG 2.1 A and AA, and lists what fails, if anything. */
async function expectAccessible(page: Page, what: string): Promise<void> {
  // Drawers and dialogs slide and fade in; colours are only measurable once they have.
  await page.waitForTimeout(300);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const found = violations.map(
    (v) =>
      `${v.id}: ${v.help}\n${v.nodes
        .slice(0, 5)
        .map(
          (n) => `    ${n.target.join(' ')}: ${n.failureSummary?.split('\n').slice(1).join(' ')}`,
        )
        .join('\n')}`,
  );
  expect(found, `${what}\n${found.join('\n')}`).toEqual([]);
}

test('the sign-in page', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Sign in for development' })).toBeVisible();
  await expectAccessible(page, 'sign-in');
});

for (const theme of ['dark', 'light'] as const) {
  test(`every screen in the ${theme} theme`, async ({ page, isMobile }, info) => {
    // Each check reads the whole page; there are a dozen of them.
    test.setTimeout(120_000);
    await signIn(page);
    const before = (await (await page.request.get('/api/settings')).json()) as Settings;
    await page.request.patch('/api/settings', { data: { theme } });
    try {
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

      const text = unique('Read **this** at https://example.com', info);
      const row = await addTodo(page, today(page), text.replace(/\*\*/g, ''));
      await addTodo(page, today(page), unique('Done already', info)).then(async (done) => {
        const saved = answered(page, 'PATCH', /^\/api\/todos\//);
        await done.locator('.todo__check').click();
        await saved;
      });
      await startEditing(row, /^Edit/);
      await row.getByRole('button', { name: /^Highlight “/ }).click();
      const palette = page.getByRole('dialog', { name: 'Highlight' });
      await expectAccessible(page, 'highlight palette');
      await palette.getByRole('button', { name: 'Yellow' }).click();
      await expect(row).toHaveAttribute('data-highlight', 'yellow');
      await expectAccessible(page, 'board');
      await page.keyboard.press('f');
      await page.getByRole('button', { name: 'Focus settings' }).click();
      await expectAccessible(page, 'focus');
      await page.getByRole('button', { name: 'Exit focus mode' }).click();

      await today(page)
        .getByRole('button', { name: /Go to date/ })
        .click();
      await expectAccessible(page, 'calendar');
      await page.getByRole('button', { name: 'Day labels', exact: true }).click();
      await expectAccessible(page, 'day labels');
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Account' }).click();
      await page.getByRole('menuitem', { name: 'Trash' }).click();
      await expectAccessible(page, 'trash');
      await page.keyboard.press('Escape');

      await page.getByRole('button', { name: 'Account' }).click();
      await page.getByRole('menuitem', { name: 'AI agents' }).click();
      await expectAccessible(page, 'AI agents');
      await page.keyboard.press('Escape');

      await page.getByRole('button', { name: 'Account' }).click();
      await page.getByRole('menuitem', { name: 'Integrations' }).click();
      await expect(page.getByText('Create calendar link')).toBeVisible();
      await expectAccessible(page, 'integrations');
      await page.getByRole('button', { name: 'Add task', exact: true }).click();
      await expectAccessible(page, 'quick capture');
      await page.keyboard.press('Escape');

      // At the start of the text: the link further along takes its own clicks.
      await startEditing(row, /^Edit/);
      await row.getByRole('button', { name: /^Open/ }).click();
      const details = page.getByRole('dialog', { name: /^Details of/ });
      await details.getByRole('textbox', { name: 'Notes' }).fill('Some **notes**\n\n- [ ] a task');
      await expectAccessible(page, 'details, writing');
      await details.getByRole('radio', { name: 'Preview' }).click();
      await expectAccessible(page, 'details, preview');
      await details.getByRole('button', { name: 'Close' }).click();

      await page.getByRole('button', { name: 'Search' }).click();
      await page.getByRole('combobox', { name: 'Search to-dos and notes' }).fill('Done already');
      await expect(page.getByRole('option').first()).toBeVisible();
      await expectAccessible(page, 'search');
      await page.keyboard.press('Escape');

      await page.getByRole('button', { name: 'Repeating to-dos' }).click();
      await expectAccessible(page, 'repeating to-dos');
      await page.getByRole('button', { name: 'New repeating to-do' }).click();
      await expectAccessible(page, 'new repeating to-do');
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');

      await page.getByRole('button', { name: 'Account' }).click();
      await expectAccessible(page, 'account menu');
      await page.getByRole('menuitem', { name: 'Preferences' }).click();
      await expectAccessible(page, 'preferences');
      await page.keyboard.press('Escape');

      if (isMobile) await page.getByRole('button', { name: 'Lists' }).click();
      await expectAccessible(page, 'lists');
      if (!isMobile) {
        await page.keyboard.press('?');
        await expectAccessible(page, 'keyboard shortcuts');
        await page.keyboard.press('Escape');
      }
    } finally {
      await page.request.patch('/api/settings', { data: { theme: before.theme } });
    }
  });
}
