import { celebrate } from './DeviceOptions.ts';
import { RowChecklist } from './RowChecklist.tsx';
import { formatShortcut } from './FormatBar.tsx';
import { msg, pack } from './i18n.ts';
import {
  checklist,
  headingText,
  rowKind,
  TODO_TEXT_MAX,
  type Highlight,
  type Todo,
} from '@dayferry/domain';
import { HighlightDialog } from './HighlightPicker.tsx';
import {
  Highlighter,
  ChevronDown,
  Check,
  NotebookText,
  PanelRightOpen,
  Repeat,
  X,
} from 'lucide-react';
import { useContext, useLayoutEffect, useRef, useState } from 'react';
import { BoardContext } from './context.ts';
import { shortDate, truncate } from './days.ts';
import type { DragController } from './drag.ts';
import { InlineMarkdown } from './Markdown.tsx';

/** Keys that move a focused to-do: up and down its day or list, or to the next one over. */
const MOVE_KEYS: Record<string, { by?: -1 | 1; across?: -1 | 1 }> = {
  ArrowUp: { by: -1 },
  ArrowDown: { by: 1 },
  ArrowLeft: { across: -1 },
  ArrowRight: { across: 1 },
};

/**
 * One row of a day or a list. Most are to-dos, whose circle marks them done; a row whose text
 * starts with `# ` is a heading and one that is `---` a divider, which have no circle. The text
 * opens for editing in place, where Enter or leaving saves, Escape cancels, and saving it empty
 * deletes it. A row can be dragged, or moved with Alt and the arrow keys, and opened to its
 * details for notes. Small markers say it repeats or has notes.
 */
export function TodoRow({
  todo,
  drag,
  onHighlight,
  onToggle,
  onDuplicate,
  onNotes,
  onSave,
  onDelete,
  onMoveBy,
  onMoveAcross,
}: {
  todo: Todo;
  drag: DragController;
  onHighlight: (color: Highlight | null) => void;
  onToggle: () => void;
  onDuplicate: () => void;
  onNotes: (notes: string) => void;
  onSave: (text: string) => void;
  onDelete: () => void;
  onMoveBy: (step: -1 | 1) => void;
  /** To the next day, or the next list in the tab, that way. */
  onMoveAcross: (step: -1 | 1) => void;
}) {
  const [choosingColor, setChoosingColor] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(todo.text);
  const field = useRef<HTMLTextAreaElement>(null);
  const cancelled = useRef(false);
  const { animation, lastToday, rules, openDetails, bulletStyle, openRule, activeTask, focus } =
    useContext(BoardContext);
  const rule = todo.ruleId ? rules.get(todo.ruleId) : undefined;
  const kind = rowKind(todo.text);
  const bullet =
    kind === 'todo' && bulletStyle !== 'plain' && /^-\s+\S/.test(todo.text)
      ? bulletStyle
      : undefined;
  const items = checklist(todo.notes);
  const storageKey = 'dayferry-expanded-' + (focus ? 'focus-' : 'board-') + todo.id;
  const [expanded, setOpen] = useState(
    () =>
      localStorage.getItem('remember-checklists') === '1' &&
      localStorage.getItem(storageKey) === '1',
  );
  const setExpanded = (value: boolean) => {
    setOpen(value);
    if (localStorage.getItem('remember-checklists') === '1') {
      if (value) localStorage.setItem(storageKey, '1');
      else localStorage.removeItem(storageKey);
    }
  };
  const progress = useRef<HTMLButtonElement>(null);
  const count = items.filter((item) => item.checked).length;
  const checklistId = 'checklist-' + todo.id;
  const name =
    kind === 'divider'
      ? 'divider'
      : truncate(kind === 'heading' ? headingText(todo.text) : todo.text);

  // The field grows with its text, a ruled line at a time.
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = '0';
    el.style.height = `${el.scrollHeight}px`;
  }, [draft, editing]);

  const startEditing = () => {
    setDraft(todo.text);
    cancelled.current = false;
    setEditing(true);
  };

  const finish = () => {
    setEditing(false);
    if (cancelled.current) return;
    if (!draft.trim()) onDelete();
    else if (draft !== todo.text) onSave(draft);
  };

  /** Moves the to-do from the keyboard, then puts the focus back on it in its new place. */
  const moveFromKeyboard = (key: string): boolean => {
    const move = MOVE_KEYS[key];
    if (!move) return false;
    if (move.by) onMoveBy(move.by);
    if (move.across) onMoveAcross(move.across);
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`li[data-id="${todo.id}"] .todo__edit`)?.focus(),
    );
    return true;
  };

  const label =
    kind === 'divider'
      ? msg('Edit the divider')
      : msg(
          'Edit “{0}”{1}{2}',
          name,
          kind === 'heading' ? msg(', a heading') : '',
          todo.ruleId ? msg(', a repeating to-do') : '',
        );

  return (
    <li
      className={`todo todo--${kind}${todo.done ? ' todo--done' : ''}${editing ? ' todo--editing' : ''}`}
      data-highlight={todo.highlight}
      data-current={activeTask === todo.id || undefined}
      data-id={todo.id}
      onPointerDown={editing ? undefined : (e) => drag.begin(e, todo.id, todo.text)}
    >
      {kind === 'todo' ? (
        <button
          type="button"
          className="todo__check"
          aria-pressed={todo.done}
          aria-label={todo.done ? msg('Mark “{0}” not done', name) : msg('Mark “{0}” done', name)}
          onClick={(e) => {
            if (!todo.done) celebrate(animation, lastToday === todo.id, e.currentTarget);
            onToggle();
          }}
        >
          <span className="todo__circle">{todo.done && <Check size={11} strokeWidth={3} />}</span>
        </button>
      ) : (
        <span className="todo__gutter" aria-hidden="true" />
      )}
      {editing ? (
        <textarea
          ref={field}
          className="todo__field"
          value={draft}
          rows={1}
          maxLength={TODO_TEXT_MAX}
          aria-label={msg('To-do text')}
          enterKeyHint="done"
          autoFocus
          onFocus={(e) => {
            const end = e.currentTarget.value.length;
            e.currentTarget.setSelectionRange(end, end);
          }}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
              e.preventDefault();
              e.currentTarget.blur();
              if (draft.trim()) onDuplicate();
              return;
            }
            if (formatShortcut(e, setDraft)) return;
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.blur();
            } else if (e.key === 'Escape') {
              cancelled.current = true;
              e.currentTarget.blur();
            }
          }}
          onBlur={finish}
        />
      ) : (
        // The text is shown as written, its links working; a button without content lies under
        // it and takes every click and key that is not a link's. A button may not hold links.
        <span className="todo__body">
          <button
            type="button"
            className="todo__edit"
            aria-label={label}
            aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight Shift+Enter Control+D Meta+D"
            onClick={startEditing}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
                e.preventDefault();
                onDuplicate();
              } else if (e.altKey && moveFromKeyboard(e.key)) {
                e.preventDefault();
              } else if (e.key === 'Enter' && e.shiftKey) {
                e.preventDefault();
                openDetails(todo.id);
              } else if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                startEditing();
              }
            }}
          />

          <span
            className="todo__text"
            data-bullet={bullet}
            onClick={(e) => {
              if (!(e.target as Element).closest('a,button')) startEditing();
            }}
          >
            {kind === 'divider' ? (
              <span className="todo__rule" />
            ) : (
              <InlineMarkdown
                text={
                  kind === 'heading'
                    ? headingText(todo.text)
                    : bullet
                      ? todo.text.slice(1).trimStart()
                      : todo.text
                }
              />
            )}
            {todo.ruleId && (
              <button
                type="button"
                aria-label={msg('Schedule for “{0}”', name)}
                onClick={() => (rule ? openRule(rule, todo) : openDetails(todo.id))}
                className="todo__marker todo__marker--repeat"
                title={rule ? pack().describeRule(rule) : msg('Repeats')}
              >
                <Repeat size={12} aria-hidden="true" />
              </button>
            )}
            {todo.ruleId && todo.occurrence && todo.day && todo.occurrence !== todo.day && (
              <span className="todo__progress" title={msg('Original date')}>
                {shortDate(todo.occurrence)}
              </span>
            )}
            {items.length > 0 && (
              <button
                type="button"
                ref={progress}
                id={checklistId + '-toggle'}
                data-complete={count === items.length}
                className="todo__progress checklist-toggle"
                title={msg('Checklist')}
                aria-label={msg(
                  'Checklist for “{0}”, {1}/{2}',
                  name,
                  String(count),
                  String(items.length),
                )}
                aria-expanded={expanded}
                aria-controls={expanded ? checklistId : undefined}
                onClick={() => setExpanded(!expanded)}
              >
                {count}/{items.length}
                <ChevronDown size={13} aria-hidden="true" />
              </button>
            )}
            {(todo.notes || todo.imageIds?.length) && (
              <button
                type="button"
                aria-label={msg('Notes for “{0}”', name)}
                onClick={() => openDetails(todo.id)}
                className="todo__marker todo__marker--notes"
                title={msg('Has notes')}
              >
                <NotebookText size={12} aria-hidden="true" />
              </button>
            )}
          </span>
        </span>
      )}
      {choosingColor && (
        <HighlightDialog
          value={todo.highlight ?? null}
          onChange={onHighlight}
          onClose={() => setChoosingColor(false)}
        />
      )}
      <span className="todo__actions">
        <button
          type="button"
          className="todo__action"
          aria-label={msg('Highlight “{0}”', name)}
          title={msg('Highlight')}
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => {
            if (editing) field.current?.blur();
            setChoosingColor(true);
          }}
        >
          <Highlighter size={14} />
        </button>
        <button
          type="button"
          className="todo__action"
          aria-label={msg('Open “{0}”', name)}
          title={msg('Details and notes')}
          // Keeps the text field from losing focus, and saving, before the details open.
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => {
            if (editing) field.current?.blur();
            openDetails(todo.id);
          }}
        >
          <PanelRightOpen size={14} />
        </button>
        <button
          type="button"
          className="todo__action todo__action--delete"
          aria-label={msg('Delete “{0}”', name)}
          title={msg('Delete')}
          // Keeps the text field from losing focus, and saving, before the delete.
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => {
            cancelled.current = true;
            onDelete();
          }}
        >
          <X size={14} />
        </button>
      </span>
      {expanded && !editing && items.length > 0 && (
        <div
          id={checklistId}
          className="row-checklist"
          role="group"
          aria-labelledby={checklistId + '-toggle'}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              setExpanded(false);
              progress.current?.focus();
            }
          }}
        >
          <RowChecklist notes={todo.notes} save={onNotes} />
        </div>
      )}
    </li>
  );
}
