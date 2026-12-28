import { msg } from './i18n.ts';
import type { List, Todo } from '@dayferry/domain';
import { useState } from 'react';
import { ColumnBody } from './ColumnBody.tsx';
import type { DragController } from './drag.ts';
import { MoreMenu } from './MoreMenu.tsx';
import { NameField } from './NameField.tsx';
import type { BoardStore } from './store.ts';

/** One undated list: its name, which a click renames, its menu, and its to-dos. */
export function ListColumn({
  list,
  todos,
  first,
  last,
  store,
  drag,
  onDelete,
}: {
  list: List;
  todos: Todo[];
  /** Whether it is the first or last list of its tab, which it cannot move past. */
  first: boolean;
  last: boolean;
  store: BoardStore;
  drag: DragController;
  onDelete: () => void;
}) {
  const [renaming, setRenaming] = useState(false);
  return (
    <section className="day day--list" data-list={list.id} aria-label={list.name}>
      <header className="list__header">
        {renaming ? (
          <NameField
            initial={list.name}
            label={msg('List name')}
            className="list__name-field"
            onSave={(name) => {
              store.renameList(list.id, name);
              setRenaming(false);
            }}
            onCancel={() => setRenaming(false)}
          />
        ) : (
          <h2 className="list__name">
            <button
              type="button"
              className="list__name-button"
              title={msg('Rename')}
              onClick={() => setRenaming(true)}
            >
              {list.name}
            </button>
          </h2>
        )}
        <MoreMenu
          label={msg('More for “{0}”', list.name)}
          items={[
            { label: msg('Rename'), onSelect: () => setRenaming(true) },
            {
              label: msg('Move left'),
              onSelect: () => store.moveList(list.id, -1),
              disabled: first,
            },
            {
              label: msg('Move right'),
              onSelect: () => store.moveList(list.id, 1),
              disabled: last,
            },
            { label: msg('Delete list'), onSelect: onDelete, danger: true },
          ]}
        />
      </header>
      <ColumnBody
        place={{ listId: list.id }}
        todos={todos}
        loaded
        newLabel={msg('Add a to-do to {0}', list.name)}
        store={store}
        drag={drag}
      />
    </section>
  );
}
