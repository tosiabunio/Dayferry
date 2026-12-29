import { msg } from './i18n.ts';
import type { Place, Todo } from '@dayferry/domain';
import { use, useEffect, useState, useRef } from 'react';
import { BoardContext } from './context.ts';
import type { DragController } from './drag.ts';
import { NewTodo } from './NewTodo.tsx';
import type { BoardStore } from './store.ts';
import { TodoRow } from './TodoRow.tsx';

/**
 * A day or list with its tasks and the input for the next one.
 * Clicking the space below the tasks focuses the input.
 */
export function ColumnBody({
  place,
  todos,
  loaded,
  newLabel,
  store,
  drag,
}: {
  place: Place;
  todos: Todo[];
  /** Until loaded, the column is not shown as empty, only as not yet known. */
  loaded: boolean;
  /** The accessible name of the line that adds a to-do here. */
  newLabel: string;
  store: BoardStore;
  drag: DragController;
}) {
  const input = useRef<HTMLInputElement>(null);
  const { showCompleted, offline, focus, gestures } = use(BoardContext);
  const body = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(false);
  const [pull, setPull] = useState(0);
  useEffect(() => {
    const el = body.current;
    if (!gestures || !loaded || !el || top) return;
    const scroll = el.closest<HTMLElement>('.lists--screen .lists__columns') ?? el;
    let start: Touch | undefined;
    let distance = 0;
    const cancel = () => {
      start = undefined;
      distance = 0;
      setPull(0);
    };
    const begin = (e: TouchEvent) => {
      cancel();
      if (
        e.touches.length === 1 &&
        scroll.scrollTop <= 0 &&
        !(e.target as Element).closest('input,textarea,button:not(.todo__edit),a,dialog')
      )
        start = e.touches[0];
    };
    const move = (e: TouchEvent) => {
      if (!start) return;
      const point = e.touches[0];
      if (!point || e.touches.length !== 1 || drag.dragging || scroll.scrollTop > 0)
        return cancel();
      const dy = point.clientY - start.clientY;
      if (dy < 0 || Math.abs(point.clientX - start.clientX) > dy) return cancel();
      if (e.cancelable) e.preventDefault();
      distance = dy;
      setPull(dy >= 72 ? 2 : 1);
    };
    const end = () => {
      if (distance >= 72 && !drag.dragging) {
        setTop(true);
        if ('vibrate' in navigator) navigator.vibrate(10);
      }
      cancel();
    };
    el.addEventListener('touchstart', begin, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', cancel);
    return () => {
      el.removeEventListener('touchstart', begin);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', cancel);
    };
  }, [gestures, loaded, drag, top]);
  const shown = showCompleted ? todos : todos.filter((t) => !t.done);
  return (
    <div
      ref={body}
      className="day__body"
      aria-busy={!loaded && !offline}
      onClick={(e) => {
        if (e.target === e.currentTarget) input.current?.focus();
      }}
    >
      {pull > 0 && (
        <div className="pull-hint" role="status">
          {pull === 2 ? msg('Release to add at the top') : msg('Pull to add at the top')}
        </div>
      )}
      {top && loaded && (
        <NewTodo
          day={place.day}
          label={msg('Add at the top')}
          onFinish={() => setTop(false)}
          onBatch={(rows) => rows.reverse().forEach((row) => store.create(place, row, {}, true))}
          onAdd={(text) => store.create(place, text, undefined, true)}
        />
      )}
      <ul className="day__list">
        {shown.map((todo) => (
          <TodoRow
            key={String(focus) + todo.id}
            todo={todo}
            drag={drag}
            onHighlight={(highlight) => store.update(todo.id, { highlight })}
            onToggle={() => store.update(todo.id, { done: !todo.done })}
            onDuplicate={() => store.duplicate(store.getState().todos.get(todo.id) ?? todo)}
            onNotes={(notes) => store.update(todo.id, { notes })}
            onSave={(text) => store.update(todo.id, { text })}
            onDelete={() => store.remove(todo.id)}
            onMoveBy={(step) => store.moveBy(todo.id, step)}
            onMoveAcross={(step) => store.moveAcross(todo.id, step)}
          />
        ))}
      </ul>
      {loaded ? (
        <NewTodo
          day={place.day}
          ref={input}
          label={newLabel}
          onBatch={(rows) => rows.forEach((row) => store.create(place, row, {}))}
          onAdd={(text, atTop) => store.create(place, text, undefined, atTop)}
        />
      ) : (
        offline && (
          <p className="day__offline">{msg('Not on this device. It shows once you are online.')}</p>
        )
      )}
    </div>
  );
}
