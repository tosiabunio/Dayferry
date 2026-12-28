import { FormatBar, formatShortcut } from './FormatBar.tsx';
import { msg, locale, pack } from './i18n.ts';
import { HighlightPicker } from './HighlightPicker.tsx';
import {
  addDays,
  type Tab,
  type List,
  type Place,
  rowKind,
  TODO_TEXT_MAX,
  type Rule,
  type Todo,
} from '@dayferry/domain';
import { CalendarDays, Check, Repeat, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { IconButton } from './IconButton.tsx';
import { NotesMarkdown } from './Markdown.tsx';
import type { BoardStore } from './store.ts';
import { useModal } from './modal.ts';
import { Segmented } from './Segmented.tsx';

/** Notes are saved this long after the last key, as well as on leaving the field. */
const SAVE_AFTER_MS = 800;
const NOTES_MAX = 50_000;

/** When something was saved, in a few words: "just now", "5 minutes ago", "at 14:05". */
export function savedWhen(at: string, now: Date): string {
  const then = new Date(at);
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60_000);
  if (minutes < 1) return msg('just now');
  if (minutes < 60) return pack().minutes(minutes);
  if (then.toDateString() === now.toDateString())
    return msg('at {0}', then.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }));
  return msg(
    'on {0}',
    then.toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }),
  );
}

/** A text field that grows with its text. */
function useGrow(value: string) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = '0';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return ref;
}

/**
 * Everything about one to-do, at the side of the board (the whole screen on a phone): its
 * text, whether it is done, what repeats it, and its notes, written in Markdown and shown
 * formatted. Changes save as they are made; closing saves anything left.
 */
export function DetailsPanel({
  todo,
  where,
  rule,
  store,
  today,
  tabs,
  lists,
  onDestination,
  onMove,
  onRepeat,
  onClose,
}: {
  todo: Todo;
  /** Where the to-do is: its day, or its list. */
  where: string;
  rule: Rule | undefined;
  store: BoardStore;
  today: string;
  tabs: readonly Tab[];
  lists: readonly List[];
  onDestination: (place: Place) => void;
  onMove: () => void;
  onRepeat: () => void;
  onClose: () => void;
}) {
  const dialog = useModal();
  const kind = rowKind(todo.text);
  const [title, setTitle] = useState(todo.text);
  const [notes, setNotes] = useState(todo.notes);
  const [mode, setMode] = useState<'write' | 'preview'>(todo.notes ? 'preview' : 'write');
  const titleRef = useGrow(title);
  const notesRef = useGrow(mode === 'write' ? notes : '');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // What is typed here and not yet saved; a change from another device does not overwrite it.
  const editingTitle = useRef(false);
  const notesDirty = useRef(false);
  // The latest notes typed and the latest to-do, for a save that a timer starts later.
  const latestNotes = useRef(notes);
  const latestTodo = useRef(todo);
  latestTodo.current = todo;
  const [now, setNow] = useState(() => new Date());
  // The notes field takes the focus when the panel opens on a to-do without notes, and when
  // the formatted notes are clicked to change them.
  const focusNotes = useRef(!todo.notes);

  useEffect(() => {
    // The time the notes were saved is said in words, which change as time goes by.
    const tick = setInterval(() => setNow(new Date()), 30_000);
    return () => {
      clearInterval(tick);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  // After showModal, which focuses the first control it finds.
  useEffect(() => {
    const el = notesRef.current;
    if (mode !== 'write' || !focusNotes.current || !el) return;
    focusNotes.current = false;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [mode, notesRef]);

  useEffect(() => {
    if (!editingTitle.current) setTitle(todo.text);
  }, [todo.text]);
  useEffect(() => {
    if (notesDirty.current) return;
    setNotes(todo.notes);
    latestNotes.current = todo.notes;
  }, [todo.notes]);

  const saveTitle = () => {
    editingTitle.current = false;
    if (!title.trim()) setTitle(todo.text);
    else if (title !== todo.text) store.update(todo.id, { text: title });
  };

  const saveNotes = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!notesDirty.current) return;
    notesDirty.current = false;
    const current = latestTodo.current;
    if (latestNotes.current !== current.notes)
      store.update(current.id, { notes: latestNotes.current });
  };

  const editTitle = (text: string) => {
    editingTitle.current = true;
    setTitle(text);
  };
  const editNotes = (value: string) => {
    notesDirty.current = true;
    latestNotes.current = value;
    setNotes(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(saveNotes, SAVE_AFTER_MS);
  };
  const close = () => {
    saveTitle();
    saveNotes();
    onClose();
  };

  const tomorrow = addDays(today, 1);
  function move(place: Place) {
    saveTitle();
    saveNotes();
    onDestination(place);
  }
  const saving = notesDirty.current || store.isSaving(todo.id);

  return (
    <dialog
      ref={dialog}
      className="drawer details"
      aria-label={msg('Details of “{0}”', todo.text)}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="drawer__inner">
        <header className="drawer__header">
          <p className="details__where">{where}</p>
          <IconButton label={msg('Close')} onClick={close}>
            <X size={18} />
          </IconButton>
        </header>
        <div className="drawer__body details__body">
          <div className="details__head">
            {kind === 'todo' && (
              <button
                type="button"
                className={`details__done${todo.done ? ' details__done--on' : ''}`}
                aria-pressed={todo.done}
                aria-label={todo.done ? msg('Done; mark not done') : msg('Mark done')}
                title={todo.done ? msg('Mark not done') : msg('Mark done')}
                onClick={() => store.update(todo.id, { done: !todo.done })}
              >
                <span className="todo__circle">
                  {todo.done && <Check size={11} strokeWidth={3} />}
                </span>
              </button>
            )}
            <textarea
              ref={titleRef}
              className="details__title"
              value={title}
              rows={1}
              maxLength={TODO_TEXT_MAX}
              aria-label={msg('To-do text')}
              onChange={(e) => editTitle(e.target.value)}
              onKeyDown={(e) => {
                if (formatShortcut(e, editTitle)) return;
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              onBlur={saveTitle}
            />
          </div>
          <FormatBar field={titleRef} update={editTitle} />
          <HighlightPicker
            value={todo.highlight ?? null}
            onChange={(highlight) => store.update(todo.id, { highlight })}
          />
          <div className="task-destinations">
            <button
              type="button"
              className="date-action"
              disabled={todo.day === today}
              onClick={() => move({ day: today })}
            >
              {msg('Today')}
            </button>
            <button
              type="button"
              className="date-action"
              disabled={todo.day === tomorrow}
              onClick={() => move({ day: tomorrow })}
            >
              {msg('Tomorrow')}
            </button>
            <button
              type="button"
              className="date-action"
              onClick={() => {
                saveTitle();
                saveNotes();
                onMove();
              }}
            >
              <CalendarDays size={16} aria-hidden="true" />
              {msg('Move to date')}
            </button>
            {lists.some((l) => l.id !== todo.listId) && (
              <select
                className="input"
                aria-label={msg('Move to list')}
                value=""
                onChange={(e) => {
                  if (e.target.value) move({ listId: e.target.value });
                }}
              >
                <option value="" disabled>
                  {msg('Move to list')}
                </option>
                {tabs.map((tab) => {
                  const targets = lists.filter((l) => l.tabId === tab.id && l.id !== todo.listId);
                  return (
                    targets.length > 0 && (
                      <optgroup key={tab.id} label={tab.name}>
                        {targets.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ))}
                      </optgroup>
                    )
                  );
                })}
              </select>
            )}
          </div>
          {kind === 'todo' && (!todo.ruleId || rule) && (
            <button
              type="button"
              className="date-action"
              onClick={() => {
                saveTitle();
                saveNotes();
                onRepeat();
              }}
            >
              <Repeat size={16} aria-hidden="true" />
              {rule ? msg('Edit series') : msg('Make repeating')}
            </button>
          )}
          {rule && (
            <p className="details__repeat">
              <Repeat size={14} aria-hidden="true" />
              {pack().describeRule(rule)} {msg('· Changes here affect only this occurrence.')}
            </p>
          )}

          <section className="details__notes" aria-labelledby="details-notes">
            <div className="details__notes-bar">
              <h3 id="details-notes" className="rules__heading">
                {msg('Notes')}
              </h3>
              <Segmented
                label={msg('Notes view')}
                value={mode}
                options={[
                  { value: 'write', label: msg('Write') },
                  { value: 'preview', label: msg('Preview') },
                ]}
                wide
                onChange={(m) => {
                  if (m === 'preview') saveNotes();
                  setMode(m);
                }}
              />
            </div>
            {mode === 'write' && <FormatBar field={notesRef} update={editNotes} notes />}
            {mode === 'write' ? (
              <textarea
                ref={notesRef}
                className="details__field"
                value={notes}
                maxLength={NOTES_MAX}
                aria-label={msg('Notes')}
                placeholder={msg(
                  'Notes, in Markdown: **bold**, *italic*, - lists, [links](https://…)',
                )}
                onChange={(e) => editNotes(e.target.value)}
                onKeyDown={(e) => formatShortcut(e, editNotes)}
                onBlur={saveNotes}
              />
            ) : notes.trim() ? (
              // A click on the formatted notes, anywhere but a link, goes back to writing them.
              <div
                className="details__preview"
                onClick={(e) => {
                  if ((e.target as Element).closest('a')) return;
                  focusNotes.current = true;
                  setMode('write');
                }}
              >
                <NotesMarkdown text={notes} />
              </div>
            ) : (
              <p className="details__empty">{msg('No notes yet.')}</p>
            )}
          </section>
        </div>
        <footer className="details__footer">
          <p className="details__saved" aria-live="polite">
            {saving ? msg('Saving…') : msg('Saved {0}', savedWhen(todo.updatedAt, now))}
          </p>
          <button
            type="button"
            className="button button--quiet-danger details__delete"
            onClick={() => {
              if (timer.current) clearTimeout(timer.current);
              store.remove(todo.id);
              onClose();
            }}
          >
            {msg('Delete')}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
