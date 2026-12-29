import type * as HolidayModule from '@dayferry/domain/holidays';
import { useEffect, useState } from 'react';
import { dayInfo, type Settings } from '@dayferry/domain';
import { msg } from './i18n.ts';

// Calendar data and its time zone rules are precached by the service worker.
// Keep them off the startup path unless a regional calendar is selected.
export function useHolidays(enabled: boolean) {
  const [module, setModule] = useState<typeof HolidayModule>();
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    import('@dayferry/domain/holidays')
      .then((data) => {
        if (active) setModule(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [enabled]);
  return module;
}
export function useDayInfo(settings: Settings | null) {
  const holidays = useHolidays(!!settings?.calendars?.length);
  return (day: string) =>
    dayInfo(
      day,
      settings,
      { birthday: msg('Birthday'), anniversary: msg('Anniversary') },
      holidays?.regionalHoliday,
    );
}
