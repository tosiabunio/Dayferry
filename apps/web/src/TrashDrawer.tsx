import { msg, locale, pack } from './i18n.ts';
import { TRASH_DAYS, type Todo, type TrashedTodo } from '@dayferry/domain';
import { RotateCcw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from './api.ts';
import { placeLabel, truncate } from './days.ts';
import { IconButton } from './IconButton.tsx';
import { useModal } from './modal.ts';
import type { BoardStore, BoardState } from './store.ts';

export function TrashDrawer({
  state,
  store,
  onRestore,
  onClose,
}: {
  state: BoardState;
  store: BoardStore;
  onRestore: (todo: Todo) => void;
  onClose: () => void;
}) {
  const ref = useModal();
  const [rows, setRows] = useState<TrashedTodo[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setFailed(false);
    api.trash().then(
      (items) => {
        if (active) setRows(items);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [state.offline, state.unsent, state.trashVersion, retry]);
  const items = new Map((rows ?? []).map((t) => [t.id, t]));
  for (const todo of store.recentDeletes) {
    if (
      (!rows || failed || store.isSaving(todo.id)) &&
      (!todo.listId || state.lists.some((l) => l.id === todo.listId))
    )
      items.set(todo.id, todo);
  }
  const visible = [...items.values()]
    .filter((t) => !(store.isSaving(t.id) && state.todos.has(t.id)))
    .sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
  return (
    <dialog
      ref={ref}
      className="drawer"
      aria-labelledby="trash-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer__inner">
        <header className="drawer__header">
          <h2 className="drawer__title" id="trash-title">
            {msg('Trash')}
          </h2>
          <IconButton label={msg('Close')} onClick={onClose}>
            <X size={18} />
          </IconButton>
        </header>
        <div className="drawer__body">
          <p className="trash__hint">{pack().trash(TRASH_DAYS)}</p>
          {failed ? (
            <p role="status">
              {msg('Only recent deletions in this tab are available.')}{' '}
              <button className="date-action" onClick={() => setRetry((r) => r + 1)}>
                {msg('Try again')}
              </button>
            </p>
          ) : !rows ? (
            <p role="status">{msg('Loading…')}</p>
          ) : visible.length === 0 ? (
            <p className="rules__empty">{msg('Trash is empty.')}</p>
          ) : null}
          <ul className="trash__items">
            {visible.map((t) => (
              <li key={t.id}>
                <div>
                  <strong>{t.text}</strong>
                  <p>{placeLabel(t, state.today, state.tabs ?? [], state.lists)}</p>
                  <small>
                    {msg('Deleted')}{' '}
                    {new Date(t.deletedAt).toLocaleDateString(locale(), {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </small>
                </div>
                <button
                  className="date-action"
                  type="button"
                  onClick={() => onRestore(t)}
                  aria-label={msg('Restore ') + truncate(t.text)}
                >
                  <RotateCcw size={15} aria-hidden="true" /> {msg('Restore')}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </dialog>
  );
}
