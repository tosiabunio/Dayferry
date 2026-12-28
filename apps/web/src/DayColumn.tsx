import { msg } from './i18n.ts';
import type { CalendarDate, Todo, dayInfo } from '@dayferry/domain';
import { CalendarDays } from 'lucide-react';
import { ColumnBody } from './ColumnBody.tsx';
import { fullDate, relativeDay, shortDate, weekdayName } from './days.ts';
import type { DragController } from './drag.ts';
import type { BoardStore } from './store.ts';

export function DayColumn({
  onDate,
  info,
  onLabels,
  day,
  today,
  todos,
  loaded,
  store,
  drag,
}: {
  info: ReturnType<typeof dayInfo>;
  onLabels: () => void;
  onDate: (day: CalendarDate) => void;
  day: CalendarDate;
  today: CalendarDate | null;
  todos: Todo[];
  loaded: boolean;
  store: BoardStore;
  drag: DragController;
}) {
  const relative = relativeDay(day, today);
  const when =
    today === null ? '' : day === today ? ' day--today' : day < today ? ' day--past' : '';

  return (
    <section
      className={`day${when}`}
      data-day={day}
      data-weekend={info.weekend}
      data-holiday={!!info.holiday}
      aria-current={day === today ? 'date' : undefined}
      aria-label={fullDate(day)}
    >
      <header className="day__header">
        <button
          className="day__jump"
          type="button"
          onClick={() => onDate(day)}
          aria-label={msg('Go to date from {0}', fullDate(day))}
          title={msg('Go to date')}
        >
          <CalendarDays size={15} aria-hidden="true" />
        </button>
        <p className="day__date">
          {relative && <span className="day__relative">{relative}</span>}
          {shortDate(day)}
        </p>
        <h2 className="day__name">{weekdayName(day)}</h2>
      </header>
      {info.summary && (
        <button type="button" className="day-label" title={info.summary} onClick={onLabels}>
          {info.summary}
        </button>
      )}
      <ColumnBody
        place={{ day }}
        todos={todos}
        loaded={loaded}
        newLabel={msg('Add a to-do on {0}', fullDate(day))}
        store={store}
        drag={drag}
      />
    </section>
  );
}
