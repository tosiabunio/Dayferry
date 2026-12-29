import { expect, test } from '@playwright/test';
import { today } from './helpers.ts';

test.use({ locale: 'pl-PL', serviceWorkers: 'allow' });
test('Polish onboarding and persistent language changes keep the same board', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'pl');
  const choose = page.getByRole('combobox');
  await choose.selectOption('en');
  await expect(page.getByRole('button', { name: 'Sign in for development' })).toBeVisible();
  await choose.selectOption('pl');
  await page.getByRole('button', { name: 'Zaloguj się do wersji testowej' }).click();
  const input = today(page).getByPlaceholder('Dodaj zadanie');
  await input.fill('Spacer w weekendy');
  await expect(today(page).getByRole('status')).toHaveText('W weekendy');
  await input.press('Escape');
  await expect(today(page).locator('.day__relative')).toHaveText('Dzisiaj');
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.locator('html')).toHaveAttribute('lang', 'pl');
  await page.getByRole('button', { name: 'Konto' }).click();
  await page.getByRole('menuitem', { name: 'Ustawienia' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ustawienia' });
  await expect(dialog.getByRole('radio', { name: 'Papierowa łódka' })).toBeVisible();
  await dialog.getByLabel('Język').selectOption('en');
  await expect(other.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('dialog', { name: 'Preferences' })).toBeVisible();
  await page.reload();
  await expect(today(page).getByPlaceholder('Add a to-do')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('Polish works offline after a reload and fits a 320px touch screen', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Zaloguj się do wersji testowej' }).click();
  const input = today(page).getByPlaceholder('Dodaj zadanie');
  await expect(input).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(await page.locator('.topbar').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await page.keyboard.press('r');
  await expect(page.getByRole('searchbox', { name: 'Szukaj serii' })).toBeVisible();
  await page.getByLabel('Sortuj serie według').selectOption('next');
  expect(
    await page.locator('.series-tools').evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  try {
    await context.setOffline(true);
    await page.reload();
    await expect(input).toBeVisible();
    await expect(page.locator('.banner--offline')).toContainText('Wyświetlam ostatni stan');
    const title = 'Odebrać książkę ' + crypto.randomUUID();
    await input.fill(title);
    await input.press('Enter');
    const banner = page.locator('.banner--offline');
    await expect(banner).toContainText('1 oczekująca zmiana');
    await page.reload();
    await expect(input).toBeVisible();
    await expect(today(page).getByText(title, { exact: true })).toBeVisible();
    await expect(banner).toContainText('1 oczekująca zmiana');
  } finally {
    await context.setOffline(false);
  }
});

test('Polish task actions fit a narrow phone with list destinations', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Zaloguj się do wersji testowej' }).click();
  await expect(today(page)).toBeVisible();
  const tab = await page.request.post('/api/tabs', {
    data: { name: 'Karta ' + info.project.name },
  });
  const tabId = (await tab.json()).id;
  await page.request.post('/api/lists', { data: { tabId, name: 'Lista ' + info.project.name } });
  await page.reload();
  const title = 'Kolory ' + info.project.name;
  const input = today(page).getByPlaceholder('Dodaj zadanie');
  await input.fill(title);
  await input.press('Enter');
  const row = today(page).locator('li.todo').filter({ hasText: title });
  await row
    .getByRole('button', { name: 'Edytuj „' + title + '”' })
    .click({ position: { x: 4, y: 10 } });
  await row.getByRole('button', { name: 'Otwórz „' + title + '”' }).click();
  const select = page.getByRole('combobox', { name: 'Przenieś na listę' });
  await expect(select).toBeVisible();
  expect(await select.evaluate((el) => el.clientWidth >= el.parentElement!.clientWidth - 2)).toBe(
    true,
  );
  await expect(page.getByRole('button', { name: 'Żółty', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lista kontrolna', exact: true })).toBeVisible();
  expect(
    await page.locator('.details__body').evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
});

test('Polish integrations and quick capture fit a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Zaloguj się do wersji testowej' }).click();
  await page.getByRole('button', { name: 'Konto' }).click();
  await page.getByRole('menuitem', { name: 'Integracje' }).click();
  const drawer = page.getByRole('dialog', { name: 'Integracje' });
  await expect(drawer.getByText('Utwórz link do kalendarza')).toBeVisible();
  expect(
    await drawer.locator('.drawer__body').evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await drawer.getByRole('button', { name: 'Dodaj zadanie', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Szybkie dodawanie' });
  await expect(dialog.getByLabel('Tytuł zadania')).toBeFocused();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});
