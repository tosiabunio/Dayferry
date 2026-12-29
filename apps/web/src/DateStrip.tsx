import { addDays, toUtcDate, type CalendarDate } from '@dayferry/domain';
import { locale } from './i18n.ts';
import { visibleDays } from './days.ts';

export function DateStrip({ start, today }: { start: CalendarDate; today: CalendarDate }) {
  const weekday = new Intl.DateTimeFormat(locale(), { weekday: 'short', timeZone: 'UTC' });
  return (
    <div className="date-strip" aria-hidden="true">
      {visibleDays(addDays(start, -3), 7).map((day) => (
        <span key={day} data-drop-day={day} data-today={day === today}>
          {weekday.format(toUtcDate(day))}
          <strong>{day.slice(-2)}</strong>
        </span>
      ))}
    </div>
  );
}
