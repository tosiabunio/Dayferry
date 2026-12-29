import Holidays from 'date-holidays';
export const countries = ['US', 'GB', 'DE', 'FR', 'CA'] as const;
const directory = new Holidays();
export const regions = Object.fromEntries(
  countries.map((country) => [country, directory.getStates(country, 'en') || {}]),
) as Record<string, Record<string, string>>;
export const calendarCodes = countries.flatMap((country) => [
  country,
  ...Object.keys(regions[country]!).map((state) => country + '.' + state),
]);
const years = new Map<string, Map<string, string>>();
export function regionalHoliday(day: string, code: string) {
  if (!calendarCodes.includes(code)) return;
  const year = Number(day.slice(0, 4));
  if (year < 1900 || year > 2100) return;
  const key = code + year;
  let dates = years.get(key);
  if (!dates) {
    const calendar = new Holidays(code, { types: ['public', 'bank'], languages: ['en'] });
    dates = new Map(calendar.getHolidays(year).map((h) => [h.date.slice(0, 10), h.name]));
    if (years.size >= 48) years.delete(years.keys().next().value!);
    years.set(key, dates);
  }
  const title = dates.get(day);
  return title ? code + ' · ' + title : undefined;
}
