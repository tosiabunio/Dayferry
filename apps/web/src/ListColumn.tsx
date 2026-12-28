import { ShareDialog } from './Sharing.tsx';
import { msg } from './i18n.ts';
import { useModal } from './modal.ts';
import type { List, Tab, Todo } from '@dayferry/domain';
import { useState } from 'react';
import { ColumnBody } from './ColumnBody.tsx';
import type { DragController } from './drag.ts';
import { MoreMenu } from './MoreMenu.tsx';
import { NameField } from './NameField.tsx';
import type { BoardStore } from './store.ts';

/** One undated list: its name, which a click renames, its menu, and its to-dos. */
export function ListColumn({
  list,
  tabs,
  onSelectTab,
  todos,
  first,
  last,
  store,
  drag,
  onDelete,
}: {
  list: List;
  tabs: readonly Tab[];
  onSelectTab: (id: string) => void;
  todos: Todo[];
  /** Whether it is the first or last list of its tab, which it cannot move past. */
  first: boolean;
  last: boolean;
  store: BoardStore;
  drag: DragController;
  onDelete: () => void;
}) {
  const [sharing, setSharing] = useState(false);
  const [moving, setMoving] = useState(false);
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
            {
              label: msg('Move to tab'),
              disabled: tabs.length < 2,
              onSelect: () => setMoving(true),
            },
            {
              label: msg('Duplicate list'),
              onSelect: () => {
                const id = store.addList(list.tabId, msg('Copy of {0}', list.name));
                if (id) for (const task of todos) store.duplicate(task, { listId: id });
              },
            },
            { label: msg('Share list'), onSelect: () => setSharing(true) },
            { label: msg('Delete list'), onSelect: onDelete, danger: true },
          ]}
        />
      </header>
      {sharing && <ShareDialog id={list.id} name={list.name} close={() => setSharing(false)} />}
      {moving && (
        <TabPicker
          tabs={tabs.filter((t) => t.id !== list.tabId)}
          onClose={() => setMoving(false)}
          onPick={(id) => {
            setMoving(false);
            store.moveListToTab(list.id, id);
            onSelectTab(id);
          }}
        />
      )}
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

function TabPicker({
  tabs,
  onPick,
  onClose,
}: {
  tabs: Tab[];
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const ref = useModal();
  return (
    <dialog ref={ref} className="dialog" aria-label={msg('Move to tab')} onCancel={onClose}>
      <h2 className="dialog__title">{msg('Move to tab')}</h2>
      {tabs.map((tab) => (
        <button type="button" className="menu__item" key={tab.id} onClick={() => onPick(tab.id)}>
          {tab.name}
        </button>
      ))}
      <div className="dialog__actions">
        <button type="button" className="button" onClick={onClose}>
          {msg('Cancel')}
        </button>
      </div>
    </dialog>
  );
}
