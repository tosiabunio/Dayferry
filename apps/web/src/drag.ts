import type { Place } from '@dayferry/domain';
import type { PointerEvent as ReactPointerEvent } from 'react';

/** Where a dragged to-do would land: in this day or list, after this to-do, or first for null. */
export interface DropTarget {
  place: Place;
  afterId: string | null;
}

/** How far a mouse moves with its button down before the to-do comes with it. */
const MOUSE_SLOP = 5;
/** How long a finger rests on a to-do to pick it up, and how far it may stray meanwhile. */
const HOLD_MS = 400;
const TOUCH_SLOP = 8;
/** The band at each side of the days where a held to-do moves the board by a day. */
const EDGE = 40;
const EDGE_FIRST_MS = 500;
const EDGE_REPEAT_MS = 800;
/** How long a held to-do rests on a screen's button, on a phone, to go to that screen. */
const SWITCH_MS = 500;
/** The band at the edges of a scrolling box that scrolls it, and the fastest scroll per frame. */
const SCROLL_BAND = 48;
const SCROLL_MAX = 14;

/** Days and lists: the columns a to-do can be dropped in. */
const COLUMNS = 'section[data-day], section[data-list]';

interface Press {
  id: string;
  text: string;
  row: HTMLElement;
  /** Where the touch began. Touch events keep going there, even once React has removed it. */
  origin: EventTarget;
  pointerId: number;
  touch: boolean;
  startX: number;
  startY: number;
  x: number;
  y: number;
  /** Where in the row it was picked up, so the copy under the pointer does not jump. */
  offsetX: number;
  offsetY: number;
  hold?: ReturnType<typeof setTimeout>;
  // Opening the strip can put an unmoved finger inside the scroll band.
  waitForInwardMove?: boolean;
  lastMotion?: number;
}

/**
 * Drag and drop of to-dos, by mouse and by touch, between days and lists.
 *
 * A mouse drags once it has moved a few pixels; a click stays a click. A finger has to rest on
 * the to-do for a moment first, so a swipe or a scroll that starts on a to-do stays one. While
 * dragging, a copy follows the pointer, a line shows where the to-do will land, a day or list
 * scrolls when the pointer nears its edge, and holding at either side of the days moves the
 * board a day. On a phone, resting on the button of the other screen goes there.
 *
 * Everything is read from the page as it is at each frame, so a board that moves or reloads
 * under the drag is no trouble. Escape puts the to-do back.
 */
export class DragController {
  private press: Press | null = null;
  private active = false;
  private ghost: HTMLElement | null = null;
  private indicator: HTMLElement | null = null;
  private frame = 0;
  private edge: { step: -1 | 1; at: number } | null = null;
  private switchTo: { screen: string; at: number } | null = null;

  constructor(
    private readonly options: {
      onDate: (id: string, day: string) => void;
      onDrop: (id: string, target: DropTarget) => void;
      /** The pointer has rested at a side of the days: move the board a day that way. */
      onEdge: (step: -1 | 1) => void;
      /** The pointer has rested on an element marked `data-drag-switch`: go to that screen. */
      onSwitch?: (screen: string) => void;
    },
  ) {}

  /** Whether a to-do is being dragged now. */
  get dragging(): boolean {
    return this.active;
  }

  /**
   * Keeps the page from scrolling under a finger that is dragging. The listener has to be in
   * place before the touch starts, for the browser to let it stop the scroll.
   */
  attach(container: HTMLElement): () => void {
    container.addEventListener('touchmove', this.blockScroll, { passive: false });
    return () => container.removeEventListener('touchmove', this.blockScroll);
  }

  /** From a to-do's pointerdown: may become a drag. */
  begin(e: ReactPointerEvent<HTMLElement>, id: string, text: string): void {
    if (this.press) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // The circle, the delete button, links, and the text being edited keep their own pointers;
    // the button under the text does not, so a to-do is picked up by its text.
    if ((e.target as Element).closest('button:not(.todo__edit), textarea, input, a')) return;
    const row = e.currentTarget;
    const rect = row.getBoundingClientRect();
    const touch = e.pointerType !== 'mouse';
    this.press = {
      id,
      text,
      row,
      origin: e.target,
      pointerId: e.pointerId,
      touch,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
    };
    if (touch) this.press.hold = setTimeout(() => this.start(), HOLD_MS);
    else document.body.classList.add('is-grabbing');
    this.press.origin.addEventListener('touchmove', this.blockScroll, { passive: false });
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.cancel);
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('contextmenu', this.onContextMenu);
    // Leaving the window mid-drag may lose the release; better to put the to-do back.
    window.addEventListener('blur', this.cancel);
  }

  /** Stops any drag without moving anything. */
  cancel = (): void => {
    const wasActive = this.active;
    this.finish();
    if (wasActive) this.swallowClick();
  };

  private start(): void {
    const press = this.press;
    if (!press || this.active) return;
    clearTimeout(press.hold);
    this.active = true;

    const rect = press.row.getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    ghost.textContent = press.text;
    ghost.style.width = `${rect.width}px`;
    const indicator = document.createElement('div');
    indicator.className = 'drop-indicator';
    indicator.hidden = true;
    document.body.append(ghost, indicator);
    this.ghost = ghost;
    this.indicator = indicator;

    press.row.dataset.lifted = '';
    document.body.classList.add('is-dragging');
    const strip = document.querySelector('.date-strip');
    if (strip && press.touch && press.y >= strip.getBoundingClientRect().top - SCROLL_BAND)
      press.waitForInwardMove = true;
    if (press.touch && 'vibrate' in navigator) navigator.vibrate(10);
    this.frame = requestAnimationFrame(this.tick);
  }

  private onMove = (e: PointerEvent): void => {
    const press = this.press;
    if (!press || e.pointerId !== press.pointerId) return;
    if (this.active && press.waitForInwardMove) press.lastMotion = performance.now();
    press.x = e.clientX;
    press.y = e.clientY;
    if (this.active) return;
    const distance = Math.hypot(press.x - press.startX, press.y - press.startY);
    // A finger that moves before the hold is up is scrolling or swiping, not dragging.
    if (press.touch && distance > TOUCH_SLOP) this.finish();
    else if (!press.touch && distance > MOUSE_SLOP) this.start();
  };

  private onUp = (e: PointerEvent): void => {
    const press = this.press;
    if (!press || e.pointerId !== press.pointerId) return;
    const wasActive = this.active;
    // The date strip can appear beneath a stationary finger near the bottom.
    if (
      wasActive &&
      press.touch &&
      Math.hypot(e.clientX - press.startX, e.clientY - press.startY) <= TOUCH_SLOP
    ) {
      this.cancel();
      return;
    }
    const date = wasActive
      ? document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-drop-day]')
          ?.dataset.dropDay
      : null;
    const drop = wasActive ? findTarget(e.clientX, e.clientY, press.id)?.target : null;
    this.finish();
    if (!wasActive) return;
    this.swallowClick();
    if (date) this.options.onDate(press.id, date);
    else if (drop) this.options.onDrop(press.id, drop);
  };

  private onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && this.active) {
      e.preventDefault();
      this.cancel();
    }
  };

  private onContextMenu = (e: Event): void => {
    // A long press on a phone would open the browser's menu over the to-do.
    if (this.press?.touch) e.preventDefault();
  };

  private blockScroll = (e: Event): void => {
    if (this.active && e.cancelable) e.preventDefault();
  };

  /** Each frame of a drag: follow the pointer, find where it would land, scroll, move on. */
  private tick = (): void => {
    const press = this.press;
    if (!press || !this.active) return;
    const { x, y } = press;
    if (this.ghost)
      this.ghost.style.transform = `translate(${x - press.offsetX}px, ${y - press.offsetY}px)`;

    const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-drop-day]');
    const old = document.querySelector('[data-drop-day][data-over]');
    if (old !== cell) {
      old?.removeAttribute('data-over');
      if (cell) cell.dataset.over = '';
    }
    const found = cell ? null : findTarget(x, y, press.id);
    if (this.indicator) {
      this.indicator.hidden = !found;
      if (found) {
        this.indicator.style.transform = `translate(${found.left}px, ${found.lineY - 1}px)`;
        this.indicator.style.width = `${found.width}px`;
      }
    }
    if (press.waitForInwardMove) {
      const strip = document.querySelector('.date-strip');
      if (
        !strip ||
        y < strip.getBoundingClientRect().top - SCROLL_BAND ||
        (press.lastMotion && performance.now() - press.lastMotion > 220)
      )
        press.waitForInwardMove = false;
    }
    if (found && !press.waitForInwardMove) autoScroll(found.column, x, y);
    this.followEdge(x, y);
    this.followSwitch(x, y);
    this.frame = requestAnimationFrame(this.tick);
  };

  private followEdge(x: number, y: number): void {
    const board = document.querySelector<HTMLElement>('main.columns');
    if (!board) {
      this.edge = null;
      return;
    }
    const strip = document.elementFromPoint(x, y)?.closest('.date-strip');
    const rect = (strip ?? board).getBoundingClientRect();
    const over = !!strip || (y >= rect.top && y <= rect.bottom);
    const step = !over ? null : x < rect.left + EDGE ? -1 : x > rect.right - EDGE ? 1 : null;
    board.dataset.edge = step === -1 ? 'start' : step === 1 ? 'end' : '';
    const now = performance.now();
    if (step === null) this.edge = null;
    else if (this.edge?.step !== step) this.edge = { step, at: now + EDGE_FIRST_MS };
    else if (now >= this.edge.at) {
      this.edge.at = now + EDGE_REPEAT_MS;
      this.options.onEdge(step);
    }
  }

  private followSwitch(x: number, y: number): void {
    const button = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-drag-switch]');
    const screen = button?.dataset.dragSwitch;
    const now = performance.now();
    if (!screen) this.switchTo = null;
    else if (this.switchTo?.screen !== screen) this.switchTo = { screen, at: now + SWITCH_MS };
    else if (now >= this.switchTo.at) {
      this.switchTo.at = Infinity;
      this.options.onSwitch?.(screen);
    }
  }

  private finish(): void {
    const press = this.press;
    if (press) {
      clearTimeout(press.hold);
      press.origin.removeEventListener('touchmove', this.blockScroll);
      delete press.row.dataset.lifted;
    }
    cancelAnimationFrame(this.frame);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.cancel);
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.cancel);
    document.querySelector('[data-drop-day][data-over]')?.removeAttribute('data-over');
    this.ghost?.remove();
    this.indicator?.remove();
    document.body.classList.remove('is-grabbing', 'is-dragging');
    const board = document.querySelector<HTMLElement>('main.columns');
    if (board) board.dataset.edge = '';
    this.ghost = null;
    this.indicator = null;
    this.press = null;
    this.active = false;
    this.edge = null;
    this.switchTo = null;
  }

  /** The click that ends a mouse drag must not open the to-do it was dropped on. */
  private swallowClick(): void {
    const swallow = (e: MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
    };
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
  }
}

/** How far a point is from a rectangle; zero inside it. */
function distanceTo(rect: DOMRect, x: number, y: number): number {
  const dx = x < rect.left ? rect.left - x : x > rect.right ? x - rect.right : 0;
  const dy = y < rect.top ? rect.top - y : y > rect.bottom ? y - rect.bottom : 0;
  return Math.hypot(dx, dy);
}

/**
 * The drop target under a point: the nearest day or list, and the gap between its to-dos
 * nearest the point. Returns where to draw the line too, and the column. A column still
 * loading takes no drops.
 */
export function findTarget(
  x: number,
  y: number,
  draggedId: string,
): { target: DropTarget; lineY: number; left: number; width: number; column: HTMLElement } | null {
  let nearest: HTMLElement | null = null;
  let nearestDistance = Infinity;
  for (const column of document.querySelectorAll<HTMLElement>(COLUMNS)) {
    const rect = column.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const distance = distanceTo(rect, x, y);
    if (distance < nearestDistance) {
      nearest = column;
      nearestDistance = distance;
    }
  }
  const body = nearest?.querySelector<HTMLElement>('.day__body');
  const list = nearest?.querySelector<HTMLElement>('.day__list');
  if (!nearest || !body || !list || body.getAttribute('aria-busy') === 'true') return null;
  const { day, list: listId } = nearest.dataset;
  const place: Place | null = day ? { day } : listId ? { listId } : null;
  if (!place) return null;

  const listRect = list.getBoundingClientRect();
  let afterId: string | null = null;
  let lineY = listRect.top;
  for (const row of list.querySelectorAll<HTMLElement>(':scope > li.todo[data-id]')) {
    if (row.dataset.id === draggedId) continue;
    const rect = row.getBoundingClientRect();
    if (y < rect.top + rect.height / 2) break;
    afterId = row.dataset.id ?? null;
    lineY = rect.bottom;
  }
  const visible = scrollParent(body)?.getBoundingClientRect() ?? body.getBoundingClientRect();
  lineY = Math.min(Math.max(lineY, visible.top + 1), visible.bottom);
  return {
    target: { place, afterId },
    lineY,
    left: listRect.left,
    width: listRect.width,
    column: nearest,
  };
}

/** The nearest box at or above `el` that scrolls the given way. */
function scrollParent(el: HTMLElement, axis: 'y' | 'x' = 'y'): HTMLElement | null {
  for (let node: HTMLElement | null = el; node; node = node.parentElement) {
    const style = getComputedStyle(node);
    const overflow = axis === 'y' ? style.overflowY : style.overflowX;
    const room =
      axis === 'y' ? node.scrollHeight > node.clientHeight : node.scrollWidth > node.clientWidth;
    if ((overflow === 'auto' || overflow === 'scroll') && room) return node;
  }
  return null;
}

/** How far to scroll this frame when the pointer is `inside` pixels from an edge. */
const speed = (inside: number) =>
  inside < SCROLL_BAND ? SCROLL_MAX * Math.min(1, (SCROLL_BAND - inside) / SCROLL_BAND) : 0;

/**
 * Scrolls what holds a column while the pointer is near its edge, faster the nearer: a day or
 * list up and down, and the row of lists sideways.
 */
function autoScroll(column: HTMLElement, x: number, y: number): void {
  const body = column.querySelector<HTMLElement>('.day__body');
  const down = body && scrollParent(body);
  if (down) {
    const rect = down.getBoundingClientRect();
    down.scrollTop += speed(rect.bottom - y) - speed(y - rect.top);
  }
  const across = column.parentElement && scrollParent(column.parentElement, 'x');
  if (across) {
    const rect = across.getBoundingClientRect();
    across.scrollLeft += speed(rect.right - x) - speed(x - rect.left);
  }
}
