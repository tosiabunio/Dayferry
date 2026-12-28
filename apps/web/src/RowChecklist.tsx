import { useState, useRef } from 'react';
import { checklist, editItem, setChecked, type ItemEdit } from '@dayferry/domain';
import { GripVertical, Pencil, Trash2, Check, X } from 'lucide-react';
import { InlineMarkdown } from './Markdown.tsx';
import { msg } from './i18n.ts';

export function RowChecklist({ notes, save }: { notes: string; save: (notes: string) => void }) {
  const items = checklist(notes);
  const [draft, setDraft] = useState<{ index: number; value: string; base: string } | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const moving = useRef<{ index: number; base: string } | null>(null);
  const [error, setError] = useState('');
  function change(op: ItemEdit, base = notes) {
    if (base !== notes) {
      setError(msg('Checklist changed. Cancel and try again.'));
      return false;
    }
    const updated = editItem(notes, op);
    if (updated.length > 50000) {
      setError(msg('Note is too long.'));
      return false;
    }
    setError('');
    if (updated !== notes) save(updated);
    return true;
  }
  function cancel() {
    setDraft(null);
    setError('');
  }
  function commit(more = false) {
    if (!draft || !draft.value.trim()) return;
    const op: ItemEdit =
      draft.index < 0
        ? { action: 'add', index: items.length - 1, value: draft.value }
        : { action: 'rename', index: draft.index, value: draft.value };
    if (change(op, draft.base)) {
      if (more && draft.index < 0) setDraft({ index: -1, value: '', base: editItem(notes, op) });
      else cancel();
    }
  }
  const editor = draft && (
    <div className="item-editor">
      <input
        autoFocus
        className="input"
        aria-label={msg('Checklist item')}
        value={draft.value}
        maxLength={50000}
        onChange={(e) => setDraft({ ...draft, value: e.target.value })}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Enter' || e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            if (e.key === 'Escape') cancel();
            else commit(true);
          }
        }}
      />
      <button
        type="button"
        aria-label={msg('Save item')}
        disabled={!draft.value.trim()}
        onClick={() => commit()}
      >
        <Check size={16} />
      </button>
      <button type="button" aria-label={msg('Cancel')} onClick={cancel}>
        <X size={16} />
      </button>
      {draft.index >= 0 && (
        <button
          type="button"
          aria-label={msg('Delete item')}
          onClick={() => {
            if (change({ action: 'delete', index: draft.index }, draft.base)) cancel();
          }}
        >
          <Trash2 size={15} />
        </button>
      )}
    </div>
  );
  return (
    <>
      {items.map((item, index) => (
        <div
          key={item.line}
          data-item={index}
          className={'check-item' + (target === index ? ' drop-item' : '')}
        >
          {draft?.index === index ? (
            editor
          ) : (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) => save(setChecked(notes, index, e.currentTarget.checked))}
                />
                <span>
                  <InlineMarkdown text={item.text} />
                </span>
              </label>
              {!draft && (
                <>
                  <button
                    type="button"
                    aria-label={msg('Edit item {0}', index + 1)}
                    onClick={() => setDraft({ index, value: item.text, base: notes })}
                  >
                    <Pencil size={13} />
                  </button>
                  {items.length > 1 && (
                    <button
                      className="item-grip"
                      type="button"
                      aria-label={msg('Move item {0}', index + 1)}
                      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                      onKeyDown={(e) => {
                        if (!e.altKey || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
                        e.preventDefault();
                        e.stopPropagation();
                        const to = index + (e.key === 'ArrowUp' ? -1 : 1);
                        const group = e.currentTarget.closest('.row-checklist');
                        if (items[to] && change({ action: 'move', index, to }))
                          group?.querySelectorAll<HTMLButtonElement>('.item-grip')[to]?.focus();
                      }}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        e.currentTarget.setPointerCapture(e.pointerId);
                        moving.current = { index, base: notes };
                      }}
                      onPointerMove={(e) => {
                        if (!moving.current) return;
                        const hit = document
                          .elementFromPoint(e.clientX, e.clientY)
                          ?.closest<HTMLElement>('[data-item]');
                        setTarget(
                          hit &&
                            hit.closest('.row-checklist') ===
                              e.currentTarget.closest('.row-checklist')
                            ? Number(hit.dataset.item)
                            : null,
                        );
                      }}
                      onPointerUp={() => {
                        if (moving.current && target !== null)
                          change(
                            { action: 'move', index: moving.current.index, to: target },
                            moving.current.base,
                          );
                        moving.current = null;
                        setTarget(null);
                      }}
                      onLostPointerCapture={() => {
                        moving.current = null;
                        setTarget(null);
                      }}
                    >
                      <GripVertical size={16} />
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </div>
      ))}
      {draft?.index === -1
        ? editor
        : !draft && (
            <button
              type="button"
              className="item-add"
              onClick={() => setDraft({ index: -1, value: '', base: notes })}
            >
              + {msg('Add item')}
            </button>
          )}
      {error && <small role="alert">{error}</small>}
    </>
  );
}
