import { addDays, dateOf, dateParts, daysInMonth, weekday, type CalendarDate } from './dates.ts';

import type { Settings } from './api.ts';

export interface DayLabel {
  date: CalendarDate;
  title: string;
  kind: 'birthday' | 'anniversary' | 'custom';
  yearly: boolean;
}

const fixed: Record<string, string> = {
  '01-01': 'Nowy Rok',
  '01-06': 'Trzech Króli',
  '05-01': 'Święto Pracy',
  '05-03': 'Święto Konstytucji 3 Maja',
  '08-15': 'Wniebowzięcie NMP',
  '11-01': 'Wszystkich Świętych',
  '11-11': 'Święto Niepodległości',
  '12-24': 'Wigilia',
  '12-25': 'Boże Narodzenie',
  '12-26': 'Drugi dzień Bożego Narodzenia',
};

// Gregorian computus (Meeus/Jones/Butcher). All offsets are calendar days.
function easter(year: number) {
  const a = year % 19,
    b = Math.floor(year / 100),
    c = year % 100;
  const f = Math.floor((b + 8) / 25);
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - f + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return dateOf(year, Math.floor(n / 31), (n % 31) + 1);
}

// Polish public holidays under the modern calendar (2011 onward).
export function polishHoliday(day: CalendarDate): string | undefined {
  const [year] = dateParts(day);
  if (year < 2011) return;
  const key = day.slice(5);
  if (key === '12-24' && year < 2025) return;
  if (year === 2018 && key === '11-12') return 'Święto Narodowe';
  if (fixed[key]) return fixed[key];
  const sunday = easter(year);
  if (day === sunday) return 'Wielkanoc';
  if (day === addDays(sunday, 1)) return 'Poniedziałek Wielkanocny';
  if (day === addDays(sunday, 49)) return 'Zielone Świątki';
  if (day === addDays(sunday, 60)) return 'Boże Ciało';
}

export function labelsOn(day: CalendarDate, labels: Record<string, DayLabel> = {}) {
  const [year] = dateParts(day);
  return Object.entries(labels).filter(([, label]) => {
    if (day === label.date) return true;
    if (day < label.date || !label.yearly) return false;
    const [, month, d] = dateParts(label.date);
    return day === dateOf(year, month, Math.min(d, daysInMonth(year, month)));
  });
}

export function dayInfo(
  day: CalendarDate,
  settings: Settings | null,
  names = { birthday: 'Birthday', anniversary: 'Anniversary' },
  regionalHoliday?: (day: string, code: string) => string | undefined,
) {
  const holiday =
    [
      settings?.polishHolidays ? polishHoliday(day) : undefined,
      ...(settings?.calendars ?? []).map((c) => regionalHoliday?.(day, c)),
    ]
      .filter(Boolean)
      .join(' • ') || undefined;
  const weekend = weekday(day) === 0 || weekday(day) === 6;
  const labels = labelsOn(day, settings?.dayLabels);
  const titles = labels.map(([, label]) =>
    label.kind === 'custom' ? label.title : names[label.kind] + ' · ' + label.title,
  );
  if (holiday) titles.unshift(holiday);
  return { weekend, holiday, labels, summary: titles.join(' • ') };
}
