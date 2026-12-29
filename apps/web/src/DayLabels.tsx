import { useDayInfo } from './useHolidays.ts';
import { msg } from './i18n.ts';
import { isCalendarDate, type DayLabel, type Settings } from '@dayferry/domain';
import { useState } from 'react';
import { fullDate } from './days.ts';
import { useModal } from './modal.ts';
import { newId } from './uuid.ts';

export function DayLabels({
  day,
  settings,
  onChange,
  onClose,
}: {
  day: string;
  settings: Settings;
  onChange: (id: string, label: DayLabel | null) => void;
  onClose: () => void;
}) {
  const kinds = {
    custom: msg('Custom'),
    birthday: msg('Birthday'),
    anniversary: msg('Anniversary'),
  };

  const dayInfo = useDayInfo(settings);
  const ref = useModal();
  const info = dayInfo(day);
  const [id, setId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(day);
  const [kind, setKind] = useState<DayLabel['kind']>('custom');
  const [repeat, setRepeat] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const changedRemotely = id !== null && !settings.dayLabels?.[id];
  function edit(key: string | null, label?: DayLabel) {
    setId(key);
    setTitle(label?.title ?? '');
    setDate(label?.date ?? day);
    setKind(label?.kind ?? 'custom');
    setRepeat(label?.yearly ?? false);
    setDeleting(false);
  }
  return (
    <dialog
      className="dialog label-dialog"
      ref={ref}
      aria-labelledby="labels-title"
      onCancel={onClose}
    >
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (changedRemotely || !title.trim() || !isCalendarDate(date) || deleting) return;
          onChange(id ?? newId(), {
            date,
            title: title.trim(),
            kind,
            yearly: kind !== 'custom' || repeat,
          });
          onClose();
        }}
      >
        {changedRemotely && (
          <p role="alert">
            {msg('This label was removed on another device. Close and reopen Day labels.')}
          </p>
        )}
        <h2 className="dialog__title" id="labels-title">
          {msg('Day labels')}
        </h2>
        <div>
          {fullDate(day)}
          {info.holiday && <strong> · {info.holiday}</strong>}
        </div>
        {info.labels.length > 0 && (
          <div className="label-list">
            {info.labels.map(([key, item]) => (
              <button
                key={key}
                type="button"
                aria-pressed={key === id}
                onClick={() => (key === id ? edit(null) : edit(key, item))}
              >
                <small>
                  {kinds[item.kind]}
                  {item.yearly ? msg(' · Yearly') : ''}
                </small>
                {item.title}
              </button>
            ))}
          </div>
        )}
        <label className="form__field">
          <span className="form__label">{id ? msg('Edit label') : msg('New label')}</span>
          <input
            data-autofocus
            className="input"
            required
            maxLength={100}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className="form__field">
          <span className="form__label">{msg('Type')}</span>
          <select
            className="input"
            value={kind}
            onChange={(e) => setKind(e.target.value as DayLabel['kind'])}
          >
            {Object.entries(kinds).map(([v, name]) => (
              <option key={v} value={v}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="form__field">
          <span className="form__label">{msg('First date')}</span>
          <input
            className="input"
            type="date"
            min="0101-01-01"
            max="9998-12-31"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label className="form__check">
          <input
            type="checkbox"
            checked={kind !== 'custom' || repeat}
            disabled={kind !== 'custom'}
            onChange={(e) => setRepeat(e.target.checked)}
          />
          {msg('Repeat yearly')}
        </label>
        {deleting && id ? (
          <div className="dialog__actions">
            <button className="button" type="button" onClick={() => setDeleting(false)}>
              {msg('Keep')}
            </button>
            <button
              className="button button--quiet-danger"
              type="button"
              onClick={() => {
                onChange(id, null);
                onClose();
              }}
            >
              {msg('Delete label')}
              {settings.dayLabels[id]?.yearly ? msg(' for all years') : ''}
            </button>
          </div>
        ) : (
          <div className="dialog__actions">
            {id && (
              <button
                type="button"
                className="button button--quiet-danger"
                onClick={() => setDeleting(true)}
              >
                {msg('Delete')}
              </button>
            )}
            <span className="dialog__spacer" />
            <button className="button" type="button" onClick={onClose}>
              {msg('Cancel')}
            </button>
            <button
              className="button button--primary"
              disabled={!title.trim() || changedRemotely}
              type="submit"
            >
              {id ? msg('Save') : msg('Add')}
            </button>
          </div>
        )}
      </form>
    </dialog>
  );
}
