import { msg } from './i18n.ts';
import { addDays, type CalendarDate } from '@dayferry/domain';
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import type { Screen } from './BottomNav.tsx';
import type { BoardStore } from './store.ts';
import { DragController } from './drag.ts';
import { prefersReducedMotion } from './viewport.ts';

/** How far a finger must travel sideways, in pixels, to count as a swipe. */
const SWIPE_DISTANCE = 50;
/** How long to wait for a row asked to be focused to appear, such as one on a day still loading. */
const FOCUS_WAIT_MS = 5000;

/** An element to focus once it is on the screen; `flash` makes a row light up as it is reached. */
interface FocusRequest {
  selector: string;
  flash: boolean;
  at: number;
}

/** Keys typed into these are text, not shortcuts. */
export const TYPING = 'input, textarea, select, [contenteditable="true"]';

export function useBoardDrag(
  store: BoardStore,
  start: CalendarDate,
  goTo: (day: CalendarDate) => void,
  setScreen: (to: Screen) => void,
) {
  // Dragging a to-do. Holding it at a side of the board moves the board a day that way; the
  // ref lets the controller, made once, reach the current `start`. On a phone, holding it on
  // the button of the other screen goes there.
  const shift = useRef<(step: -1 | 1) => void>(() => {});
  useLayoutEffect(() => {
    shift.current = (step) => goTo(addDays(start, step));
  });
  const [drag] = useState(
    () =>
      new DragController({
        onDate: (id, day) => store.moveToDate(id, day),
        onDrop: (id, target) => store.move(id, target.place, target.afterId),
        onEdge: (step) => shift.current(step),
        onSwitch: (to) => {
          if (to === 'days' || to === 'lists') setScreen(to);
        },
      }),
  );
  useEffect(() => () => drag.cancel(), [drag]);

  // Moving through the days slides the columns a little, the way they went.
  const columnsEl = useRef<HTMLDivElement>(null);
  const previousStart = useRef(start);
  useLayoutEffect(() => {
    const before = previousStart.current;
    previousStart.current = start;
    if (before === start || !columnsEl.current || prefersReducedMotion()) return;
    const offset = start > before ? 24 : -24;
    columnsEl.current.animate(
      [
        { transform: `translateX(${offset}px)`, opacity: 0.4 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 180, easing: 'ease-out' },
    );
  }, [start]);

  useEffect(() => (columnsEl.current ? drag.attach(columnsEl.current) : undefined), [drag]);

  // Keep the original day navigation outside tasks. Long presses belong to drag.
  const swipe = useRef<{
    pointer: number;
    x: number;
    y: number;
    row: HTMLElement | null;
    days: boolean;
  } | null>(null);
  const clearSwipe = () => {
    if (swipe.current?.row) delete swipe.current.row.dataset.swipe;
    swipe.current = null;
  };
  const onPointerDown = (e: PointerEvent) => {
    clearSwipe();
    const target = e.target as Element;
    if (
      e.pointerType !== 'touch' ||
      !e.isPrimary ||
      target.closest('input,textarea,a,button:not(.todo__edit),dialog')
    )
      return;
    const days = !!target.closest('main.columns');
    const row =
      store.getState().settings?.swipeTasks && target.closest('.board--phone')
        ? target.closest<HTMLElement>('li.todo--todo:not(.todo--editing)')
        : null;
    if (row || days)
      swipe.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, row, days };
  };
  const taskDirection = (dx: number, dy: number) =>
    Math.abs(dx) >= 80 && Math.abs(dx) > Math.abs(dy) * 2
      ? dx > 0
        ? msg('Tomorrow')
        : msg('Trash')
      : null;
  const onPointerMove = (e: PointerEvent) => {
    const from = swipe.current;
    if (!from?.row || from.pointer !== e.pointerId || drag.dragging) return;
    const dx = e.clientX - from.x,
      dy = e.clientY - from.y;
    if (Math.abs(dy) > 18 && Math.abs(dy) > Math.abs(dx)) {
      clearSwipe();
      return;
    }
    const direction = taskDirection(dx, dy);
    if (direction) from.row.dataset.swipe = direction;
    else delete from.row.dataset.swipe;
  };
  const onPointerUp = (e: PointerEvent) => {
    const from = swipe.current;
    clearSwipe();
    if (!from || e.pointerId !== from.pointer || drag.dragging) return;
    const dx = e.clientX - from.x,
      dy = e.clientY - from.y;
    if (from.row) {
      const direction = taskDirection(dx, dy);
      const id = from.row.dataset.id;
      if (!direction || !id || !from.row.isConnected) return;
      if (direction === msg('Trash')) store.remove(id);
      else store.moveToTomorrow(id);
    } else if (from.days && Math.abs(dx) >= SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy) * 1.5)
      goTo(addDays(start, dx < 0 ? 1 : -1));
  };
  return {
    drag,
    columnsEl,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel: clearSwipe,
  };
}

export function useBoardFocus() {
  // Focusing a row once it is there: after a jump it may be on a day still loading.
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  useEffect(() => {
    if (!focusRequest) return;
    if (Date.now() - focusRequest.at > FOCUS_WAIT_MS) {
      setFocusRequest(null);
      return;
    }
    const el = document.querySelector<HTMLElement>(focusRequest.selector);
    if (!el) return;
    setFocusRequest(null);
    // A row jumped to is brought to the middle; one only given back the focus, just into view.
    el.scrollIntoView({
      block: focusRequest.flash ? 'center' : 'nearest',
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
    const target = el.matches(TYPING) ? el : el.querySelector<HTMLElement>('.todo__edit');
    target?.focus({ preventScroll: true });
    if (focusRequest.flash) {
      el.classList.remove('todo--flash');
      void el.offsetWidth; // so that the animation starts again
      el.classList.add('todo--flash');
      el.addEventListener('animationend', () => el.classList.remove('todo--flash'), { once: true });
    }
  });
  // A request that never finds its row would otherwise wait for the next render to give up.
  useEffect(() => {
    if (!focusRequest) return;
    const timer = setTimeout(() => setFocusRequest(null), FOCUS_WAIT_MS);
    return () => clearTimeout(timer);
  }, [focusRequest]);

  return setFocusRequest;
}
