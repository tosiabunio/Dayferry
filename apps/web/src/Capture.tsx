import { useState } from 'react';
import { TODO_TEXT_MAX, type List, type Tab, type Place } from '@dayferry/domain';
import { useModal } from './modal.ts';
import { msg } from './i18n.ts';

const key = 'dayferry-capture';
function draft(): string | null {
  const raw = sessionStorage.getItem(key);
  if (!raw) return null;
  try {
    const { time, data } = JSON.parse(raw);
    if (typeof time === 'number' && typeof data === 'string' && Date.now() - time < 600000)
      return data;
  } catch {
    // A malformed draft should not prevent opening the board.
  }
  return null;
}
export function prepareCapture() {
  if (draft() === null) sessionStorage.removeItem(key);
  if (location.pathname !== '/capture') return;
  const data = location.hash.slice(1) || location.search.slice(1);
  if (data) sessionStorage.setItem(key, JSON.stringify({ data, time: Date.now() }));
  history.replaceState(null, '', '/capture');
}
export function capturePending() {
  return location.pathname === '/capture' || draft() !== null;
}
export function closeCapture() {
  sessionStorage.removeItem(key);
  if (location.pathname === '/capture') history.replaceState(null, '', '/');
}
export function captureFields(input: string) {
  const p = new URLSearchParams(input);
  const text = p.get('text')?.trim() ?? '';
  const url = p.get('url')?.trim() || text.match(/https?:\/\/[^\s]+/)?.[0] || '';
  const title = p.get('title')?.trim() || text.split('\n')[0] || url;
  const notes = [
    text === title ? '' : text,
    url && (text === title || !text.includes(url)) ? url : '',
  ]
    .filter(Boolean)
    .join('\n');
  return { title, notes };
}
export function Capture({
  today,
  tabs,
  lists,
  onSave,
  onClose,
}: {
  today: string;
  tabs: readonly Tab[];
  lists: readonly List[];
  onSave: (place: Place, title: string, notes: string) => void;
  onClose: () => void;
}) {
  const ref = useModal();
  const [initial] = useState(() => captureFields(draft() ?? ''));
  const [text, setText] = useState(initial.title);
  const [notes, setNotes] = useState(initial.notes);
  const [day, setDay] = useState(today);
  const [list, setList] = useState('');
  return (
    <dialog ref={ref} className="dialog" aria-labelledby="capture-title" onCancel={onClose}>
      <form
        className="integration-fields"
        onSubmit={(e) => {
          e.preventDefault();
          onSave(list ? { listId: list } : { day }, text.trim(), notes);
          onClose();
        }}
      >
        <h2 className="dialog__title" id="capture-title">
          {msg('Quick capture')}
        </h2>
        <label>
          {msg('Task title')}
          <input data-autofocus required value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <label>
          {msg('Notes')}
          <textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <label>
          {msg('Add to')}
          <select value={list} onChange={(e) => setList(e.target.value)}>
            <option value="">{msg('Calendar')}</option>
            {tabs.map((tab) => (
              <optgroup key={tab.id} label={tab.name}>
                {lists
                  .filter((l) => l.tabId === tab.id)
                  .map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        {!list && (
          <label>
            {msg('Date')}
            <input
              required
              type="date"
              min="0101-01-01"
              max="9998-12-31"
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </label>
        )}
        {(text.length > TODO_TEXT_MAX || notes.length > 50000) && (
          <small role="alert">{msg('Shorten the title or notes.')}</small>
        )}
        <div className="dialog__actions">
          <button type="button" className="button" onClick={onClose}>
            {msg('Cancel')}
          </button>
          <button
            className="button button--primary"
            disabled={
              !text.trim() ||
              text.length > TODO_TEXT_MAX ||
              notes.length > 50000 ||
              (!!list && !lists.some((l) => l.id === list))
            }
          >
            {msg('Add task')}
          </button>
        </div>
      </form>
    </dialog>
  );
}
