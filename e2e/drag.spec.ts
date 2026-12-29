import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  addDays,
  addTodo,
  answered,
  column,
  columns,
  signIn,
  textsOn,
  today,
  unique,
} from './helpers.ts';

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

/**
 * Scrolls a to-do to the middle of its day, clear of the bands at the top and foot that scroll
 * the day during a drag. Every test adds to the same days, so they grow long.
 */
const toMiddle = (row: Locator) => row.evaluate((el) => el.scrollIntoView({ block: 'center' }));

async function centre(locator: Locator): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Not on screen');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** A point just inside the top of an element, which drops before it. */
async function justAbove(locator: Locator): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Not on screen');
  return { x: box.x + box.width / 2, y: box.y + 4 };
}

async function todayDay(page: Page): Promise<string> {
  const day = await today(page).getAttribute('data-day');
  if (!day) throw new Error('No column is marked as today.');
  return day;
}

test.describe('with a mouse', () => {
  test.skip(({ isMobile }) => isMobile, 'Phones drag by touch.');

  /** Drags from one point to another as a hand would, in small steps. */
  async function mouseDrag(
    page: Page,
    from: { x: number; y: number },
    to: { x: number; y: number },
  ) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 12 });
    await page.mouse.up();
  }

  test('pressing shows the grabbing cursor before movement and a click still edits', async ({
    page,
  }, info) => {
    const row = await addTodo(page, today(page), unique('Press to grab', info));
    await toMiddle(row);
    const target = row.locator('.todo__edit');
    const point = await centre(target);
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    await expect(target).toHaveCSS('cursor', 'grabbing');
    await expect(page.locator('.drag-ghost')).toHaveCount(0);
    await page.mouse.up();
    await expect(row.getByRole('textbox')).toBeVisible();
    await expect(page.locator('body')).not.toHaveCSS('cursor', 'grabbing');
    await page.keyboard.press('Escape');
    await row.locator('.todo__check').hover();
    await page.mouse.down();
    await expect(row.locator('.todo__check')).not.toHaveCSS('cursor', 'grabbing');
    await page.mouse.up();
  });

  test('a to-do dragged above another lands there, and stays after a reload', async ({
    page,
  }, info) => {
    const a = unique('Drag A', info);
    const b = unique('Drag B', info);
    const c = unique('Drag C', info);
    const rowA = await addTodo(page, today(page), a);
    await addTodo(page, today(page), b);
    const rowC = await addTodo(page, today(page), c);
    await toMiddle(rowA);

    const moved = answered(page, 'POST', /\/move$/);
    await mouseDrag(page, await centre(rowC.locator('.todo__text')), await justAbove(rowA));
    await moved;
    // The drop did not open the to-do for editing.
    await expect(rowC.getByRole('textbox')).toHaveCount(0);

    const check = async () => {
      const texts = await textsOn(today(page));
      expect(texts.slice(texts.indexOf(c), texts.indexOf(c) + 3)).toEqual([c, a, b]);
    };
    await check();
    await page.reload();
    await check();
  });

  test('a to-do dragged to another day moves there', async ({ page }, info) => {
    const text = unique('Drag to tomorrow', info);
    const row = await addTodo(page, today(page), text);
    await toMiddle(row);
    const tomorrow = column(page, addDays(await todayDay(page), 1));

    const moved = answered(page, 'POST', /\/move$/);
    await mouseDrag(
      page,
      await centre(row.locator('.todo__text')),
      await centre(tomorrow.getByPlaceholder('Add a to-do')),
    );
    await moved;
    await page.reload();
    expect(await textsOn(tomorrow)).toContain(text);
    expect(await textsOn(today(page))).not.toContain(text);
  });

  test('holding a to-do at the side of the board moves the board on', async ({ page }, info) => {
    const text = unique('Drag far ahead', info);
    const row = await addTodo(page, today(page), text);
    await toMiddle(row);
    const start = await todayDay(page);
    const board = await page.locator('main.columns').boundingBox();
    if (!board) throw new Error('No board');

    const from = await centre(row.locator('.todo__text'));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(board.x + board.width - 12, from.y, { steps: 12 });
    await expect(page.locator('main.columns')).toHaveAttribute('data-edge', 'end');
    // Held at the edge for a moment, the board moves on by a day.
    await expect(columns(page).first()).not.toHaveAttribute('data-day', start, { timeout: 3000 });

    // Back into the board, onto the last day shown, and let go.
    const last = columns(page).last();
    const target = await centre(last.locator('.day__body'));
    await page.mouse.move(target.x, target.y, { steps: 6 });
    const day = await last.getAttribute('data-day');
    const moved = answered(page, 'POST', /\/move$/);
    await page.mouse.up();
    await moved;
    expect(day! > start).toBe(true);
    expect(await textsOn(column(page, day!))).toContain(text);
  });

  test('Escape puts a dragged to-do back', async ({ page }, info) => {
    const text = unique('Drag and regret', info);
    const row = await addTodo(page, today(page), text);
    await toMiddle(row);
    const tomorrow = column(page, addDays(await todayDay(page), 1));
    const from = await centre(row.locator('.todo__text'));
    const to = await centre(tomorrow.locator('.day__body'));

    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await expect(page.locator('.drop-indicator')).toBeVisible();
    await expect(page.locator('body')).toHaveCSS('cursor', 'grabbing');
    await page.keyboard.press('Escape');
    await expect(page.locator('body')).not.toHaveCSS('cursor', 'grabbing');
    await page.mouse.up();
    await expect(page.locator('.drop-indicator')).toHaveCount(0);
    expect(await textsOn(today(page))).toContain(text);
  });
});

test.describe('with the keyboard', () => {
  test.skip(({ isMobile }) => isMobile, 'Phones have no keyboard shortcuts.');

  test('Alt and the arrows move a to-do up, down, and to the next day', async ({ page }, info) => {
    const a = unique('Key A', info);
    const b = unique('Key B', info);
    await addTodo(page, today(page), a);
    const rowB = await addTodo(page, today(page), b);
    const textB = rowB.locator('.todo__edit');

    await textB.focus();
    let moved = answered(page, 'POST', /\/move$/);
    await page.keyboard.press('Alt+ArrowUp');
    await moved;
    let texts = await textsOn(today(page));
    expect(texts.indexOf(b)).toBe(texts.indexOf(a) - 1);
    await expect(textB).toBeFocused();

    moved = answered(page, 'POST', /\/move$/);
    await page.keyboard.press('Alt+ArrowRight');
    await moved;
    const tomorrow = column(page, addDays(await todayDay(page), 1));
    expect(await textsOn(tomorrow)).toContain(b);
    await expect(tomorrow.locator('li', { hasText: b }).locator('.todo__edit')).toBeFocused();
    await expect(page).toHaveURL(/\/$/);

    await page.reload();
    texts = await textsOn(today(page));
    expect(texts).toContain(a);
    expect(texts).not.toContain(b);
  });
});

test.describe('by touch', () => {
  test.skip(({ isMobile }) => !isMobile, 'Only phones have a touchscreen here.');

  /** Real touch input through the browser's DevTools protocol; Playwright itself only taps. */
  async function touch(page: Page) {
    const cdp = await page.context().newCDPSession(page);
    const send = (
      type: 'touchStart' | 'touchMove' | 'touchEnd',
      points: { x: number; y: number }[],
    ) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    return {
      async drag(
        from: { x: number; y: number },
        to: { x: number; y: number },
        holdMs: number,
      ): Promise<void> {
        await send('touchStart', [from]);
        if (holdMs) await page.waitForTimeout(holdMs);
        const steps = 12;
        for (let i = 1; i <= steps; i++)
          await send('touchMove', [
            {
              x: from.x + ((to.x - from.x) * i) / steps,
              y: from.y + ((to.y - from.y) * i) / steps,
            },
          ]);
        await send('touchEnd', []);
      },
    };
  }

  test('pull down adds first, a date drop can be undone', async ({ page }, info) => {
    const label = unique('Top', info);
    await addTodo(page, today(page), unique('Existing row', info));
    const body = today(page).locator('.day__body');
    await body.evaluate((el) => (el.scrollTop = 0));
    const box = (await body.boundingBox())!;
    // Start beside the checkmark, clear of links in other tests' long titles.
    const from = { x: box.x + 40, y: box.y + 15 };
    const finger = await touch(page);
    await finger.drag(from, { ...from, y: from.y + 110 }, 0);
    const field = page.getByRole('textbox', { name: 'Add at the top' });
    await expect(field).toBeFocused();
    const saved = answered(page, 'POST', /^\/api\/todos$/);
    await field.fill(label);
    await field.press('Enter');
    await saved;
    await page.reload();
    const first = today(page).locator('li.todo').first();
    await expect(first).toContainText(label);
    const cdp = await page.context().newCDPSession(page);
    const point = await centre(first.locator('.todo__edit'));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    const strip = page.locator('.date-strip');
    await expect(strip).toBeVisible();
    const stripBox = (await strip.boundingBox())!;
    const dayBox = (await body.boundingBox())!;
    expect(dayBox.y + dayBox.height).toBeLessThanOrEqual(stripBox.y + 1);
    const target = await centre(strip.locator('[data-drop-day]').nth(4));
    const moved = answered(page, 'POST', /\/move$/);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [target] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await moved;
    await expect(today(page)).not.toContainText(label);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await expect(first).toContainText(label);
  });

  test('dragging a checklist handle reorders items without moving its task', async ({
    page,
  }, info) => {
    const row = await addTodo(page, today(page), unique('Tools', info));
    await row.locator('.todo__edit').press('Shift+Enter');
    const dialog = page.locator('.details');
    await dialog.getByRole('textbox', { name: 'Notes' }).fill('- [x] Pen\n- [ ] Paper');
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await row.locator('.checklist-toggle').click();
    await toMiddle(row);
    const finger = await touch(page);
    const handles = row.locator('.item-grip');
    await finger.drag(await centre(handles.first()), await centre(handles.last()), 0);
    await expect(row.locator('.check-item label')).toHaveText(['Paper', 'Pen']);
    await expect(row.getByRole('checkbox', { name: 'Pen' })).toBeChecked();
  });

  test('a to-do held for a moment can be dragged to a new place', async ({ page }, info) => {
    // Ensure the last two rows sit at the scroll edge even in an isolated run.
    if ((await today(page).locator('li.todo').count()) < 22) {
      const day = await todayDay(page);
      for (let i = 0; i < 22; i++) {
        const response = await page.request.post('/api/todos', {
          data: { day, text: unique('Scroll ' + i, info) },
        });
        expect(response.ok()).toBe(true);
      }
      await page.reload();
      await expect(today(page).locator('li.todo').nth(21)).toBeAttached();
    }
    const a = unique('Touch A', info);
    const b = unique('Touch B', info);
    const rowA = await addTodo(page, today(page), a);
    const rowB = await addTodo(page, today(page), b);
    await toMiddle(rowA);
    const finger = await touch(page);

    const moved = answered(page, 'POST', /\/move$/);
    await finger.drag(await centre(rowB.locator('.todo__text')), await justAbove(rowA), 600);
    await moved;
    const texts = await textsOn(today(page));
    expect(texts.indexOf(b)).toBe(texts.indexOf(a) - 1);
  });

  test('optional task swipes send right to tomorrow and left to Trash with undo', async ({
    page,
  }, info) => {
    await page.request.patch('/api/settings', { data: { swipeTasks: true } });
    try {
      await page.reload();
      const finger = await touch(page);
      const text = unique('Swipe me', info);
      const row = await addTodo(page, today(page), text);
      const swipe = async (dx: number) => {
        await toMiddle(row);
        const point = await centre(row.locator('.todo__text'));
        await finger.drag(point, { x: point.x + dx, y: point.y }, 0);
      };
      await swipe(-55);
      await expect(row).toBeVisible();
      const moved = answered(page, 'POST', /\/move$/);
      await swipe(120);
      await moved;
      await expect(row).toHaveCount(0);
      await page.getByRole('button', { name: 'Next day' }).click();
      await expect(row).toBeVisible();
      const removed = answered(page, 'DELETE', /^\/api\/todos\//);
      await swipe(-120);
      await removed;
      await expect(row).toHaveCount(0);
      await page.getByRole('button', { name: 'Undo', exact: true }).last().click();
      await expect(row).toBeVisible();
    } finally {
      await page.request.patch('/api/settings', { data: { swipeTasks: false } });
    }
  });

  test('a quick sideways swipe on a to-do moves the day instead', async ({ page }, info) => {
    const text = unique('Touch swipe', info);
    const row = await addTodo(page, today(page), text);
    await toMiddle(row);
    const start = await todayDay(page);
    const finger = await touch(page);

    const from = await centre(row.locator('.todo__text'));
    await finger.drag(from, { x: from.x - 200, y: from.y }, 0);
    await expect(columns(page).first()).toHaveAttribute('data-day', addDays(start, 1));
    await page.getByRole('button', { name: 'Today', exact: true }).click();
    expect(await textsOn(today(page))).toContain(text);
  });
});
