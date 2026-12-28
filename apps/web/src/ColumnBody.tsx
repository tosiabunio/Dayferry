import { msg } from './i18n.ts';
import type { Place, Todo } from '@dayferry/domain';
import { use, useRef } from 'react';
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
  const { showCompleted, offline, focus } = use(BoardContext);
  const shown = showCompleted ? todos : todos.filter((t) => !t.done);
  return (
    <div
      className="day__body"
      aria-busy={!loaded && !offline}
      onClick={(e) => {
        if (e.target === e.currentTarget) input.current?.focus();
      }}
    >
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
          onAdd={(text) => store.create(place, text)}
        />
      ) : (
        offline && (
          <p className="day__offline">{msg('Not on this device. It shows once you are online.')}</p>
        )
      )}
    </div>
  );
}
