import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  addDays,
  addTodo,
  answered,
  column,
  columns,
  newTodo,
  signIn,
  startEditing,
  textsOn,
  today,
  unique,
} from './helpers.ts';

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

const toMiddle = (el: Locator) => el.evaluate((node) => node.scrollIntoView({ block: 'center' }));

async function centre(locator: Locator): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Not on screen');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const screens = (page: Page) => page.getByRole('navigation', { name: 'Screens' });

/** On a phone, goes to the lists screen; on a PC the lists are always there. */
async function showLists(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) await screens(page).getByRole('button', { name: 'Lists' }).click();
  await expect(page.getByRole('button', { name: 'Add a list' })).toBeVisible();
}

/** Adds a tab, which becomes the one shown. Every test has its own, as they share a database. */
async function addTab(page: Page, name: string): Promise<void> {
  const created = answered(page, 'POST', /^\/api\/tabs$/);
  await page.getByRole('button', { name: 'Add a tab' }).click();
  const field = page.getByRole('textbox', { name: 'New tab name' });
  await field.fill(name);
  await field.press('Enter');
  await created;
  await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
}

/** Adds a list to the tab shown and returns its column, found by its id. */
async function addList(page: Page, name: string): Promise<Locator> {
  const created = answered(page, 'POST', /^\/api\/lists$/);
  await page.getByRole('button', { name: 'Add a list' }).click();
  const field = page.getByRole('textbox', { name: 'New list name' });
  await field.fill(name);
  await field.press('Enter');
  await created;
  const id = await page.getByRole('region', { name, exact: true }).getAttribute('data-list');
  expect(id).toBeTruthy();
  return page.locator(`section[data-list="${id}"]`);
}

test('a list keeps its to-dos, and its tab stays chosen after a reload', async ({
  page,
  isMobile,
}, info) => {
  const tabName = unique('Tab', info);
  const listName = unique('Someday', info);
  const text = unique('In a list', info);
  await showLists(page, isMobile);
  await addTab(page, tabName);
  const list = await addList(page, listName);
  await addTodo(page, list, text);

  await page.reload();
  await showLists(page, isMobile);
  await expect(page.getByRole('tab', { name: tabName })).toHaveAttribute('aria-selected', 'true');
  expect(await textsOn(list)).toEqual([text]);
});

test.describe('with a mouse', () => {
  test.skip(({ isMobile }) => isMobile, 'Phones drag by touch.');

  test('changing the number of days leaves undated list widths unchanged', async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await addTab(page, unique('Independent', info));
    const list = await addList(page, 'Books');
    await addList(page, 'Films');
    await addList(page, 'Music');
    const width = () => list.evaluate((el) => el.getBoundingClientRect().width);
    const initial = await width();
    for (const count of [1, 3, 7, 5]) {
      const radio = page.getByRole('radio', { name: count === 1 ? '1 day' : `${count} days` });
      if ((await radio.getAttribute('aria-checked')) !== 'true') {
        const saved = answered(page, 'PATCH', /^\/api\/settings$/);
        await radio.click();
        await saved;
      }
      await expect(columns(page)).toHaveCount(count);
      expect(await width()).toBe(initial);
    }
  });

  test('undated lists stop growing on wide screens and scroll on narrow ones', async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 1920, height: 800 });
    await addTab(page, unique('Widths', info));
    const first = await addList(page, 'Reading');
    const width = () => first.evaluate((el) => el.getBoundingClientRect().width);
    expect(await width()).toBe(320);
    await addList(page, 'Shopping');
    const last = await addList(page, 'Weekend');
    await page.setViewportSize({ width: 700, height: 800 });
    expect(await width()).toBe(240);
    const panel = page.getByRole('tabpanel');
    expect(await panel.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await newTodo(last).click();
    await expect(newTodo(last)).toBeFocused();
    await expect(newTodo(last)).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Add a list' })).toBeVisible();
  });

  async function mouseDrag(page: Page, from: Locator, to: Locator) {
    const a = await centre(from);
    const b = await centre(to);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 12 });
    const moved = answered(page, 'POST', /\/move$/);
    await page.mouse.up();
    await moved;
  }

  test('a to-do travels from a list to a day and back', async ({ page }, info) => {
    await addTab(page, unique('Tab', info));
    const list = await addList(page, unique('Errands', info));
    const text = unique('Travelling', info);
    const row = await addTodo(page, list, text);
    const day = await today(page).getAttribute('data-day');
    const tomorrow = column(page, addDays(day!, 1));

    const target = tomorrow.getByPlaceholder('Add a to-do');
    await toMiddle(target);
    await mouseDrag(page, row.locator('.todo__text'), target);
    expect(await textsOn(list)).toEqual([]);
    expect(await textsOn(tomorrow)).toContain(text);

    await toMiddle(row);
    await mouseDrag(page, row.locator('.todo__text'), list.locator('.day__body'));
    await page.reload();
    expect(await textsOn(list)).toEqual([text]);
    expect(await textsOn(tomorrow)).not.toContain(text);
  });

  test('a list is renamed, and deleted only once confirmed', async ({ page }, info) => {
    const tabName = unique('Tab', info);
    await addTab(page, tabName);
    const list = await addList(page, unique('Old name', info));
    await addTodo(page, list, unique('Keep me', info));

    const newName = unique('New name', info);
    const renamed = answered(page, 'PATCH', /^\/api\/lists\//);
    await list.getByRole('button', { name: /^Old name/ }).click();
    const field = list.getByRole('textbox', { name: 'List name' });
    await field.fill(newName);
    await field.press('Enter');
    await renamed;
    await expect(list.getByRole('heading')).toHaveText(newName);

    const more = list.getByRole('button', { name: `More for “${newName}”` });
    const dialog = page.getByRole('dialog');
    await more.click();
    await page.getByRole('menuitem', { name: 'Delete list' }).click();
    await expect(dialog).toContainText('and 1 to-do in it');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(list).toBeVisible();

    await more.click();
    await page.getByRole('menuitem', { name: 'Delete list' }).click();
    const deleted = answered(page, 'DELETE', /^\/api\/lists\//);
    await dialog.getByRole('button', { name: 'Delete list' }).click();
    await deleted;
    await expect(list).toHaveCount(0);

    // An empty tab goes without a question.
    const tabDeleted = answered(page, 'DELETE', /^\/api\/tabs\//);
    await page.getByRole('button', { name: `More for the tab “${tabName}”` }).click();
    await page.getByRole('menuitem', { name: 'Delete tab' }).click();
    await tabDeleted;
    await page.reload();
    await expect(page.getByRole('tab', { name: tabName })).toHaveCount(0);
    await expect(list).toHaveCount(0);
  });

  test('the lists pane collapses and resizes, and remembers both', async ({ page }) => {
    const pane = page.locator('section.lists');
    const settingsSaved = () => answered(page, 'PATCH', /^\/api\/settings$/);

    let saved = settingsSaved();
    await page.getByRole('button', { name: 'Hide the lists' }).click();
    await saved;
    await expect(page.locator('#lists-panel')).toHaveCount(0);
    await page.reload();
    const show = page.getByRole('button', { name: 'Show the lists' });
    await expect(show).toBeVisible();
    saved = settingsSaved();
    await show.click();
    await saved;
    await expect(page.locator('#lists-panel')).toBeVisible();

    const before = (await pane.boundingBox())!.height;
    const handle = page.getByRole('separator', { name: 'Height of the lists' });
    saved = settingsSaved();
    await handle.focus();
    await page.keyboard.press('ArrowUp');
    await saved;
    await page.reload();
    expect((await pane.boundingBox())!.height).toBe(before + 24);

    saved = settingsSaved();
    await handle.focus();
    await page.keyboard.press('ArrowDown');
    await saved;
    expect((await pane.boundingBox())!.height).toBe(before);
  });
});

test.describe('by touch', () => {
  test.skip(({ isMobile }) => !isMobile, 'Only phones have a touchscreen here.');

  async function checkListSpacing(page: Page, count: number) {
    const panel = page.getByRole('tabpanel');
    await page.evaluate(() => document.fonts.ready);
    const gaps = await panel.locator('section[data-list]').evaluateAll((lists) =>
      lists.map((list) => {
        const input = list.querySelector('input.todo__input')!.getBoundingClientRect();
        // The last input must also clear the button for adding another list.
        const next = list
          .nextElementSibling!.querySelector('header, button')!
          .getBoundingClientRect();
        return next.top - input.bottom;
      }),
    );
    expect(gaps).toHaveLength(count);
    expect(Math.min(...gaps), `Gaps below task inputs: ${gaps.join(', ')}`).toBeGreaterThan(0);
  }

  test('empty lists keep their task inputs clear of following headings on a short screen', async ({
    page,
  }, info) => {
    await showLists(page, true);
    await addTab(page, unique('Empty', info));
    for (const name of ['Books', 'Films', 'Music', 'Trips']) await addList(page, name);
    await page.setViewportSize({ width: 360, height: 420 });
    await checkListSpacing(page, 4);
  });

  test('wrapped tasks push later lists down and their inputs remain tappable', async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 320, height: 540 });
    await showLists(page, true);
    await addTab(page, unique('Plans', info));
    const first = await addList(page, 'Projects');
    const middle = await addList(page, 'Ideas');
    const last = await addList(page, 'Someday');
    const text = 'Take the train to the coast and find a place to stay for the weekend. ';
    await addTodo(page, first, text.repeat(2).trim());
    await addTodo(page, middle, text.trim());
    await checkListSpacing(page, 3);
    await newTodo(last).tap();
    await expect(newTodo(last)).toBeFocused();
    await expect(newTodo(last)).toBeInViewport();
  });

  /** One finger on the screen, through the browser's DevTools protocol. */
  async function finger(page: Page) {
    const cdp = await page.context().newCDPSession(page);
    let at = { x: 0, y: 0 };
    const send = (
      type: 'touchStart' | 'touchMove' | 'touchEnd',
      points: { x: number; y: number }[],
    ) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    return {
      async press(locator: Locator, holdMs = 600) {
        at = await centre(locator);
        await send('touchStart', [at]);
        await page.waitForTimeout(holdMs);
      },
      async moveTo(locator: Locator) {
        const from = at;
        const to = await centre(locator);
        const steps = 10;
        for (let i = 1; i <= steps; i++)
          await send('touchMove', [
            {
              x: from.x + ((to.x - from.x) * i) / steps,
              y: from.y + ((to.y - from.y) * i) / steps,
            },
          ]);
        at = to;
      },
      async lift() {
        const moved = answered(page, 'POST', /\/move$/);
        await send('touchEnd', []);
        await moved;
      },
    };
  }

  test('a to-do travels from a list to a day and back, by way of the screen buttons', async ({
    page,
  }, info) => {
    await showLists(page, true);
    await addTab(page, unique('Tab', info));
    const list = await addList(page, unique('Errands', info));
    const text = unique('Travelling', info);
    const row = await addTodo(page, list, text);
    const hand = await finger(page);

    // Held on the Days button, the to-do goes over to the days.
    await hand.press(row.locator('.todo__text'));
    await hand.moveTo(screens(page).getByRole('button', { name: 'Days' }));
    await expect(today(page)).toBeVisible();
    await hand.moveTo(today(page).locator('.day__body'));
    await hand.lift();
    expect(await textsOn(today(page))).toContain(text);

    // And back again by the Lists button.
    await toMiddle(row);
    await hand.press(row.locator('.todo__text'));
    await hand.moveTo(screens(page).getByRole('button', { name: 'Lists' }));
    await expect(list).toBeVisible();
    await hand.moveTo(list.locator('.day__body'));
    await hand.lift();
    expect(await textsOn(list)).toEqual([text]);

    await page.reload();
    await showLists(page, true);
    expect(await textsOn(list)).toEqual([text]);
  });
});

test('a tab added on one device shows on another without a reload', async ({
  page,
  browser,
  isMobile,
}, info) => {
  await showLists(page, isMobile);
  const other = await browser.newPage();
  await signIn(other);
  // The other page has the same screen as this one.
  await showLists(other, isMobile);
  const name = unique('Live tab', info);
  await addTab(other, name);
  await expect(page.getByRole('tab', { name })).toBeAttached();
  await other.close();
});

test('moves a populated list between tabs and a task to another list', async ({
  page,
  isMobile,
}, info) => {
  await showLists(page, isMobile);
  const target = unique('Target', info),
    name = unique('Move', info),
    text = unique('Car', info),
    dest = unique('Books', info);
  await addTab(page, target);
  const other = await addList(page, dest);
  await addTab(page, unique('Source', info));
  const list = await addList(page, name);
  const row = await addTodo(page, list, text);
  await list.getByRole('button', { name: 'More for “' + name + '”' }).click();
  await page.getByRole('menuitem', { name: 'Move to tab' }).click();
  const moved = answered(page, 'POST', /\/move$/);
  await page
    .getByRole('dialog', { name: 'Move to tab' })
    .getByRole('button', { name: target })
    .click();
  await moved;
  await page.reload();
  await showLists(page, isMobile);
  await expect(page.getByRole('tab', { name: target })).toHaveAttribute('aria-selected', 'true');
  await startEditing(row, text);
  await list.getByRole('button', { name: 'Open “' + text + '”' }).click();
  await page.getByRole('combobox', { name: 'Move to list' }).selectOption({ label: dest });
  await expect(other).toContainText(text);
  await expect(list).not.toContainText(text);
});

test('duplicate a list and share just the original with an anonymous visitor', async ({
  page,
  browser,
  isMobile,
}, info) => {
  await showLists(page, isMobile);
  await addTab(page, unique('Share', info));
  const name = unique('Trips', info);
  const list = await addList(page, name);
  const title = unique('Kyoto', info);
  await addTodo(page, list, title);
  const menu = list.getByRole('button', { name: /More for/ });
  await menu.click();
  await page.getByRole('menuitem', { name: 'Duplicate list' }).click();
  await expect(
    page.getByRole('region', { name: 'Copy of ' + name }).getByText(title),
  ).toBeVisible();
  await menu.click();
  await page.getByRole('menuitem', { name: 'Share list' }).click();
  const dialog = page.getByRole('dialog', { name: 'Share list' });
  await dialog.getByLabel('Message').fill('Summer');
  await dialog.getByText('Create link').click();
  const link = await dialog.getByLabel('Shared link').inputValue();
  const visitor = await browser.newPage({ locale: 'en-GB' });
  try {
    await visitor.goto(link);
    await expect(visitor.getByText(title)).toBeVisible();
    await expect(visitor.getByRole('checkbox')).toBeDisabled();
    await expect(visitor.getByText('Summer')).toBeVisible();
    await dialog.getByText('Revoke link').click();
    await expect(dialog.getByText('Create link')).toBeVisible();
    await visitor.reload();
    await expect(visitor.getByText('This list is unavailable.')).toBeVisible();
  } finally {
    await visitor.close();
  }
});
