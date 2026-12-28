import { HighlightPicker } from './HighlightPicker.tsx';
import { msg, unitName } from './i18n.ts';
import {
  checklist,
  setChecked,
  EVERY_MAX,
  nextOccurrences,
  weekday,
  occurrences,
  type Todo,
  isCalendarDate,
  RECURRENCE_UNITS,
  TODO_TEXT_MAX,
  type CalendarDate,
  type RecurrenceUnit,
  type Rule,
} from '@dayferry/domain';
import { useId, useState, type FormEvent } from 'react';
import { normalizeText, shortDate } from './days.ts';
import { ruleSummary } from './rules.ts';
import type { RuleInput } from './store.ts';
import { useModal } from './modal.ts';

/** The rule the fields describe, or what is wrong with them. */
function readFields(fields: {
  text: string;
  every: string;
  unit: RecurrenceUnit;
  startDate: string;
  ends: boolean;
  endDate: string;
}): RuleInput | string {
  const text = normalizeText(fields.text);
  if (!text) return msg('Say what to do.');
  const every = Number(fields.every);
  if (!Number.isInteger(every) || every < 1 || every > EVERY_MAX)
    return msg('Repeat every 1 to {0} {1}.', EVERY_MAX, unitName(fields.unit, EVERY_MAX));
  if (!isCalendarDate(fields.startDate)) return msg('Choose the first day.');
  if (fields.ends && !isCalendarDate(fields.endDate))
    return msg('Choose the last day, or let it go on.');
  if (fields.ends && fields.endDate < fields.startDate)
    return msg('The last day cannot be before the first.');
  return {
    text,
    every,
    unit: fields.unit,
    startDate: fields.startDate,
    endDate: fields.ends ? fields.endDate : null,
  };
}

type Scope = 'one' | 'future' | 'all' | 'today';
interface Props {
  rule: Rule | null;
  task: Todo | undefined;
  today: CalendarDate;
  onSave: (input: RuleInput, scope: Scope) => void;
  onDelete?: (() => void) | undefined;
  onClose: () => void;
}
export function RuleDialog(props: Props) {
  const { rule, task, onClose } = props;
  const dialog = useModal();
  const id = useId();
  const canSplit =
    rule && task?.occurrence && occurrences(rule, task.occurrence, task.occurrence).length;
  const [scope, setScope] = useState<Scope>(rule && task ? (canSplit ? 'future' : 'one') : 'today');
  return (
    <dialog
      ref={dialog}
      className="dialog rule-dialog"
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <h2 id={id} className="dialog__title">
        {rule ? msg('Change a repeating to-do') : msg('New repeating to-do')}
      </h2>
      {rule && (
        <label className="form__field">
          <span className="form__label">{msg('Apply changes to')}</span>
          <select
            className="input"
            value={scope}
            onChange={(e) => setScope(e.target.value as Scope)}
          >
            {task ? (
              <option value="one">{msg('Only this occurrence')}</option>
            ) : (
              <option value="today">{msg('Today and later')}</option>
            )}
            {!!canSplit && <option value="future">{msg('This and future occurrences')}</option>}
            <option value="all">{msg('Entire series, including past dates')}</option>
          </select>
        </label>
      )}
      <RuleForm key={scope} {...props} scope={scope} />
    </dialog>
  );
}

function RuleForm({
  rule,
  task,
  today,
  onSave,
  onDelete,
  onClose,
  scope,
}: Props & { scope: Scope }) {
  const single = scope === 'one';
  const template = single || !rule ? task : rule;
  const first =
    scope === 'future' && task?.occurrence
      ? task.occurrence
      : (rule?.startDate ?? task?.day ?? today);
  const [highlight, setHighlight] = useState(template?.highlight ?? null);
  const [reset, setReset] = useState(!!rule?.resetChecks);
  const [notes, setNotes] = useState(template?.notes ?? '');
  const [weekdays, setDays] = useState(rule?.weekdays ?? []);
  const [text, setText] = useState(template?.text ?? '');
  const [every, setEvery] = useState(String(rule?.every ?? 1));
  const [unit, setUnit] = useState<RecurrenceUnit>(rule?.unit ?? 'week');
  const [startDate, setStartDate] = useState(first);
  const [ends, setEnds] = useState(rule?.endDate != null);
  const [endDate, setEndDate] = useState(rule?.endDate ?? '');
  const [tried, setTried] = useState(false);

  let result = readFields({ text, every, unit, startDate, ends, endDate });
  const selected = weekdays.length
    ? weekdays
    : isCalendarDate(startDate)
      ? [weekday(startDate)]
      : [];
  if (typeof result !== 'string') {
    result.notes = notes;
    if (!single) result.resetChecks = reset;
    result.highlight = highlight;
    result.weekdays = unit === 'week' ? weekdays : [];
    if (rule && unit === rule.unit && startDate === first && (unit === 'month' || unit === 'year'))
      result.anchorDay = rule.anchorDay ?? Number(rule.startDate.slice(-2));
    if (!single && startDate < first && scope === 'future')
      result = msg('Choose this date or a later one.');
    else if (!single && !nextOccurrences(result, startDate, 1).length)
      result = msg('No date matches this schedule.');
  }
  const dates = typeof result === 'string' || single ? [] : nextOccurrences(result, today);
  const problem = typeof result === 'string' ? result : null;
  const names = [
    msg('Sunday'),
    msg('Monday'),
    msg('Tuesday'),
    msg('Wednesday'),
    msg('Thursday'),
    msg('Friday'),
    msg('Saturday'),
  ];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (typeof result !== 'string') onSave(result, scope);
  };

  return (
    <form className="form" onSubmit={submit} noValidate>
      <label className="form__field">
        <span className="form__label">{msg('To-do')}</span>
        <input
          className="input"
          value={text}
          maxLength={TODO_TEXT_MAX}
          autoComplete="off"
          data-autofocus
          onChange={(e) => setText(e.target.value)}
        />
      </label>

      <label className="form__field">
        <span className="form__label">{single ? msg('Notes') : msg('Shared notes')}</span>
        <textarea
          className="input"
          rows={2}
          maxLength={50000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>
      {!single && checklist(notes).some((i) => i.checked) && (
        <button
          type="button"
          className="date-action"
          onClick={() => setNotes(setChecked(notes, 'all', false))}
        >
          {msg('Clear checks in template')}
        </button>
      )}
      {!single && (
        <label>
          <input type="checkbox" checked={reset} onChange={(e) => setReset(e.target.checked)} />{' '}
          {msg('Start each occurrence with unchecked items')}
        </label>
      )}
      <HighlightPicker value={highlight} onChange={setHighlight} />
      {!single && (
        <>
          <fieldset className="form__field form__row">
            <legend className="form__label">{msg('Repeat every')}</legend>
            <input
              className="input input--number"
              type="number"
              inputMode="numeric"
              min={1}
              max={EVERY_MAX}
              value={every}
              aria-label={msg('How many')}
              onChange={(e) => setEvery(e.target.value)}
            />
            <select
              className="input"
              value={unit}
              aria-label={msg('Of what')}
              onChange={(e) => setUnit(e.target.value as RecurrenceUnit)}
            >
              {RECURRENCE_UNITS.map((u) => (
                <option key={u} value={u}>
                  {unitName(u, Number(every))}
                </option>
              ))}
            </select>
          </fieldset>

          {unit === 'week' && (
            <div className="rule-days">
              <div>
                <button type="button" onClick={() => setDays([1, 2, 3, 4, 5])}>
                  {msg('Weekdays')}
                </button>
                <button type="button" onClick={() => setDays([6, 0])}>
                  {msg('Weekends')}
                </button>
              </div>
              <div>
                {[1, 2, 3, 4, 5, 6, 0].map((day) => (
                  <button
                    key={day}
                    type="button"
                    title={names[day]}
                    aria-pressed={selected.includes(day)}
                    onClick={() => {
                      if (!selected.includes(day)) setDays([...selected, day]);
                      else if (selected.length > 1) setDays(selected.filter((d) => d !== day));
                    }}
                  >
                    <span className="day-name">{names[day]}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="form__row form__row--dates">
            <label className="form__field">
              <span className="form__label">{msg('First day')}</span>
              <input
                className="input"
                type="date"
                value={startDate}
                required
                onChange={(e) => setStartDate(e.target.value)}
              />
            </label>
            <div className="form__field">
              <label className="form__check">
                <input type="checkbox" checked={ends} onChange={(e) => setEnds(e.target.checked)} />
                <span className="form__label">{msg('Last day')}</span>
              </label>
              <input
                className="input"
                type="date"
                value={endDate}
                min={startDate}
                disabled={!ends}
                aria-label={msg('Last day')}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>
        </>
      )}
      <p
        className={`form__summary${tried && problem ? ' form__summary--error' : ''}`}
        aria-live="polite"
      >
        {problem
          ? tried
            ? problem
            : ''
          : single
            ? msg('Only this occurrence')
            : ruleSummary(result as RuleInput, today)}
      </p>

      {!single && !problem && (
        <div className="rule-preview" aria-label={msg('Upcoming dates')} role="group">
          {dates.length
            ? dates.map((d) => (
                <time key={d} dateTime={d}>
                  {shortDate(d)}
                </time>
              ))
            : msg('No upcoming dates')}
        </div>
      )}
      {rule && !single && (
        <small>{msg('Completed, moved and individually edited tasks keep their changes.')}</small>
      )}
      <div className="dialog__actions">
        {onDelete && !task && (
          <button type="button" className="button button--quiet-danger" onClick={onDelete}>
            {msg('Delete')}
          </button>
        )}
        <span className="dialog__spacer" />
        <button type="button" className="button" onClick={onClose}>
          {msg('Cancel')}
        </button>
        <button type="submit" className="button button--primary">
          {rule ? msg('Save') : msg('Add')}
        </button>
      </div>
    </form>
  );
}
