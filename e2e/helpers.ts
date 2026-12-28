import { expect, type Locator, type Page, type TestInfo } from '@playwright/test';

/**
 * Starts editing a to-do by clicking at the start of its text: at the middle there may be a link,
 * or a marker, which take the click themselves.
 */
export async function startEditing(row: Locator, text: string | RegExp): Promise<void> {
  const name = typeof text === 'string' ? `Edit “${text}”` : text;
  await row.getByRole('button', { name }).click({ position: { x: 4, y: 10 } });
}

/** Signs in with the development sign-in and waits for today's column to be ready. */
export async function signIn(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in for development' }).click();
  await expect(newTodo(today(page))).toBeVisible();
}

export const today = (page: Page): Locator => page.locator('section[aria-current="date"]');

export const column = (page: Page, day: string): Locator =>
  page.locator(`section[data-day="${day}"]`);

export const columns = (page: Page): Locator => page.locator('main section[data-day]');

export const newTodo = (section: Locator): Locator => section.getByPlaceholder('Add a to-do');

/**
 * The texts of a day's or a list's to-dos, in order, once it has loaded. Right after a reload a
 * day is on the screen before its to-dos are, and reading it then finds none.
 */
export async function textsOn(section: Locator): Promise<string[]> {
  await expect(section.locator('.day__body')).toHaveAttribute('aria-busy', 'false');
  return section.locator('.todo__text').allTextContents();
}

/**
 * Text no other test will have used. Every test and both projects share one database, so a
 * to-do is told apart by its text.
 */
export function unique(label: string, info: TestInfo): string {
  return `${label} ${info.project.name} ${Math.random().toString(36).slice(2, 7)}`;
}

export function addDays(day: string, count: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/** Waits for the API to answer a request, so that a reload afterwards finds the change saved. */
export function answered(page: Page, method: string, path: RegExp): Promise<unknown> {
  return page.waitForResponse(
    (res) => res.request().method() === method && path.test(new URL(res.url()).pathname),
  );
}

/** Adds a to-do on a day's column and returns the row, found by its id. */
export async function addTodo(page: Page, section: Locator, text: string): Promise<Locator> {
  const input = newTodo(section);
  const created = answered(page, 'POST', /^\/api\/todos$/);
  await input.fill(text);
  await input.press('Enter');
  await created;
  const id = await section.locator('li.todo', { hasText: text }).getAttribute('data-id');
  expect(id).toBeTruthy();
  return page.locator(`li.todo[data-id="${id}"]`);
}
