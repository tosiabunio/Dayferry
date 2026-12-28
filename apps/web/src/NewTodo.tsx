import { useConfirm } from './Confirm.tsx';
import { formatShortcut } from './FormatBar.tsx';
import { msg, pack } from './i18n.ts';
import { TODO_TEXT_MAX, parseRepeatText } from '@dayferry/domain';
import { useState, type Ref } from 'react';

/**
 * The empty line at the foot of a day. Enter adds the to-do and leaves the line ready for the
 * next; leaving the line with text in it adds it too.
 */
export function NewTodo({
  day,
  label,
  onAdd,
  onBatch,
  ref,
}: {
  day: string | undefined;
  label: string;
  onBatch: (rows: string[]) => void;
  onAdd: (text: string) => void;
  ref?: Ref<HTMLInputElement>;
}) {
  const [text, setText] = useState('');

  const [dialog, confirm] = useConfirm();
  const repeat = day ? parseRepeatText(text) : null;
  const add = () => {
    if (text.trim()) onAdd(text);
    setText('');
  };

  return (
    <>
      {' '}
      {dialog}
      <div className="todo todo--new">
        <span className="todo__gutter" aria-hidden="true" />
        <input
          ref={ref}
          className="todo__input"
          value={text}
          aria-label={label}
          placeholder={msg('Add a to-do')}
          maxLength={TODO_TEXT_MAX}
          enterKeyHint="enter"
          autoComplete="off"
          onPaste={async (e) => {
            const rows = e.clipboardData
              .getData('text/plain')
              .split(/\r\n?|\n/)
              .map((s) => s.trim())
              .filter(Boolean);
            if (rows.length < 2 || text) return;
            e.preventDefault();
            if (rows.some((s) => s.length > TODO_TEXT_MAX) || rows.length > 100) {
              window.alert(msg('Paste up to 100 lines, each up to 1000 characters.'));
              return;
            }
            if (
              await confirm(
                msg('Create {0} separate tasks without repeating schedules?', rows.length),
                msg('Add tasks'),
              )
            )
              onBatch(rows);
          }}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (formatShortcut(e, setText)) return;
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              add();
            } else if (e.key === 'Escape') {
              setText('');
              e.currentTarget.blur();
            }
          }}
          onBlur={add}
        />
      </div>
      {day && repeat && (
        <small className="repeat-hint" role="status">
          {pack().describeRule({ ...repeat, startDate: day })}
        </small>
      )}
    </>
  );
}
