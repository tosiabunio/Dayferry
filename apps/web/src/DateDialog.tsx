import { msg } from './i18n.ts';
import {
  addDays,
  dayInfo,
  type Settings,
  dateOf,
  dateParts,
  daysInMonth,
  isCalendarDate,
  weekday,
  type CalendarDate,
} from '@dayferry/domain';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { fullDate, rangeLabel } from './days.ts';
import { IconButton } from './IconButton.tsx';
import { useModal } from './modal.ts';

// Leave space for the board's look-ahead and look-behind at year boundaries.
const min = '0101-01-01';
const max = '9998-12-31';
const allowed = (day: string) => isCalendarDate(day) && day >= min && day <= max;

export function DateDialog({
  initial,
  settings,
  onLabels,
  today,
  moving = false,
  original,
  onChoose,
  onClose,
}: {
  initial: CalendarDate;
  settings: Settings | null;
  onLabels: (day: string) => void;
  today: CalendarDate;
  moving?: boolean;
  original?: CalendarDate | null;
  onChoose: (day: CalendarDate) => void;
  onClose: () => void;
}) {
  const ref = useModal();
  const [value, setValue] = useState(initial);
  const [month, setMonth] = useState(initial.slice(0, 7) + '-01');
  const [year, m] = dateParts(month);
  const previous = dateOf(year, m - 1, 1);
  const next = dateOf(year, m + 1, 1);
  const offset = (weekday(month) + 6) % 7;
  const valid = allowed(value) && (!moving || value !== original);
  const select = (day: string) => {
    setValue(day);
    if (allowed(day)) setMonth(day.slice(0, 7) + '-01');
  };
  const changeMonth = (start: CalendarDate) => {
    const [y, m] = dateParts(start);
    const day = allowed(value) ? dateParts(value)[2] : 1;
    select(dateOf(y, m, Math.min(day, daysInMonth(y, m))));
  };
  return (
    <dialog
      ref={ref}
      className="dialog calendar"
      aria-labelledby="calendar-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onChoose(value);
        }}
      >
        <h2 className="dialog__title" id="calendar-title">
          {moving ? msg('Move to date') : msg('Go to date')}
        </h2>
        <div className="calendar__nav">
          <IconButton
            label={msg('Previous month')}
            disabled={!allowed(previous)}
            onClick={() => changeMonth(previous)}
          >
            <ChevronLeft size={18} />
          </IconButton>
          <strong aria-live="polite">{rangeLabel(month, month)}</strong>
          <IconButton
            label={msg('Next month')}
            disabled={!allowed(next)}
            onClick={() => changeMonth(next)}
          >
            <ChevronRight size={18} />
          </IconButton>
        </div>
        <div className="calendar__grid">
          {[msg('Mo'), msg('Tu'), msg('We'), msg('Th'), msg('Fr'), msg('Sa'), msg('Su')].map(
            (d) => (
              <span key={d} aria-hidden="true">
                {d}
              </span>
            ),
          )}
          {Array.from({ length: daysInMonth(year, m) }, (_, i) => {
            const day = addDays(month, i);
            const info = dayInfo(day, settings, {
              birthday: msg('Birthday'),
              anniversary: msg('Anniversary'),
            });
            return (
              <button
                key={day}
                type="button"
                style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
                aria-label={fullDate(day)}
                aria-description={info.summary || undefined}
                title={info.summary || undefined}
                data-marked={!!info.summary}
                data-weekend={info.weekend}
                aria-current={day === today ? 'date' : undefined}
                aria-pressed={day === value}
                onClick={() => select(day)}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
        <div className="calendar__nav">
          <input
            aria-label={msg('Date')}
            className="input"
            type="date"
            min={min}
            max={max}
            required
            value={value}
            onChange={(e) => select(e.target.value)}
          />
          <button className="calendar__today" type="button" onClick={() => select(today)}>
            {msg('Today')}
          </button>
        </div>
        {allowed(value) && (
          <div className="calendar-labels">
            <span aria-live="polite">
              {
                dayInfo(value, settings, {
                  birthday: msg('Birthday'),
                  anniversary: msg('Anniversary'),
                }).summary
              }
            </span>
            {!moving && settings && (
              <button className="date-action" type="button" onClick={() => onLabels(value)}>
                {msg('Day labels')}
              </button>
            )}
          </div>
        )}
        <div className="dialog__actions">
          <span className="dialog__spacer" />
          <button className="button" type="button" onClick={onClose}>
            {msg('Cancel')}
          </button>
          <button type="submit" className="button button--primary" disabled={!valid}>
            {moving ? msg('Move') : msg('Go')}
          </button>
        </div>
      </form>
    </dialog>
  );
}
