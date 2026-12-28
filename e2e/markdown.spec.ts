import { expect, test, type Locator, type Page } from '@playwright/test';
import { newTodo, signIn, today, unique } from './helpers.ts';

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

/** Adds a to-do whose text is not shown as typed, and returns its row, found by its id. */
async function addRow(page: Page, section: Locator, text: string): Promise<Locator> {
  const created = page.waitForResponse(
    (res) => res.request().method() === 'POST' && new URL(res.url()).pathname === '/api/todos',
  );
  const input = newTodo(section);
  await input.fill(text);
  await input.press('Enter');
  const { id } = (await (await created).json()) as { id: string };
  return page.locator(`li.todo[data-id="${id}"]`);
}

test('a to-do shows its marks, and its link opens in a new tab', async ({
  page,
  context,
}, info) => {
  await context.route('https://example.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Example</title>' }),
  );
  const word = unique('Milk', info);
  const text = `Buy **${word}** and _bread_, see https://example.com/shop`;
  const row = await addRow(page, today(page), text);

  await expect(row.locator('strong')).toHaveText(word);
  await expect(row.locator('em')).toHaveText('bread');
  const link = row.getByRole('link', { name: 'https://example.com/shop' });
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /noopener/);

  const opened = context.waitForEvent('page');
  await link.click();
  const tab = await opened;
  await expect(tab).toHaveURL('https://example.com/shop');
  await tab.close();
  // Following the link does not start editing the to-do.
  await expect(row.getByRole('textbox')).toHaveCount(0);
});

test('a heading and a divider have no circle', async ({ page }, info) => {
  const name = unique('Errands', info);
  const heading = await addRow(page, today(page), `# ${name}`);
  await expect(heading).toHaveClass(/todo--heading/);
  await expect(heading.locator('.todo__text')).toHaveText(name);
  await expect(heading.locator('.todo__check')).toHaveCount(0);
  await expect(heading.getByRole('button', { name: `Edit “${name}”, a heading` })).toBeVisible();

  const divider = await addRow(page, today(page), '---');
  await expect(divider).toHaveClass(/todo--divider/);
  await expect(divider.locator('.todo__rule')).toBeVisible();
  await expect(divider.locator('.todo__check')).toHaveCount(0);

  // Editing a heading shows what was typed, mark and all.
  await heading.getByRole('button', { name: /^Edit/ }).click();
  await expect(heading.getByRole('textbox')).toHaveValue(`# ${name}`);
  await heading.getByRole('textbox').press('Escape');

  for (const row of [heading, divider]) {
    await row.getByRole('button', { name: /^Edit/ }).click();
    await row.getByRole('button', { name: /^Delete/ }).click();
    await expect(row).toHaveCount(0);
  }
});

test('formatting shortcuts take precedence over search while typing', async ({ page }) => {
  const field = newTodo(today(page));
  await field.fill('Read');
  await field.press('ControlOrMeta+a');
  await field.press('ControlOrMeta+i');
  await expect(field).toHaveValue('*Read*');
  await field.press('ControlOrMeta+a');
  await field.press('ControlOrMeta+k');
  await expect(field).toHaveValue('[*Read*](https://)');
  await expect(field).toBeFocused();
  await expect
    .poll(() =>
      field.evaluate((el: HTMLInputElement) =>
        el.value.slice(el.selectionStart!, el.selectionEnd!),
      ),
    )
    .toBe('https://');
  await page.keyboard.insertText('https://example.com');
  await expect(field).toHaveValue('[*Read*](https://example.com)');
});
