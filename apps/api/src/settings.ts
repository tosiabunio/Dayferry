import type { ColumnCount, Settings, SettingsPatch, Size, Theme } from '@dayferry/domain';
import type { Db } from './db.ts';

interface SettingsRow {
  timezone: string;
  theme: Theme;
  columns: number;
  text_size: Size;
  spacing: Size;
  show_completed: number;
  ruled_lines: number;
  polish_holidays: number;
  calendars: string;
  swipe_tasks: number;
  bullet_style: Settings['bulletStyle'];
  day_labels: string;
  start_on: 'today' | 'yesterday';
  accent: string;
  lists_collapsed: number;
  lists_height: number;
}

export function getSettings(db: Db): Settings {
  const row = db.prepare<[], SettingsRow>('SELECT * FROM settings WHERE id = 1').get();
  if (!row) throw new Error('The settings row is missing');
  return {
    timezone: row.timezone,
    theme: row.theme,
    columns: row.columns as ColumnCount,
    textSize: row.text_size,
    spacing: row.spacing,
    showCompleted: row.show_completed === 1,
    ruledLines: row.ruled_lines === 1,
    polishHolidays: !!row.polish_holidays,
    calendars: JSON.parse(row.calendars),
    swipeTasks: !!row.swipe_tasks,
    bulletStyle: row.bullet_style,
    dayLabels: JSON.parse(row.day_labels) as Settings['dayLabels'],
    startOn: row.start_on,
    accent: row.accent,
    listsCollapsed: row.lists_collapsed === 1,
    listsHeight: row.lists_height,
  };
}

/** Columns of the settings table, by the name the API uses. */
const COLUMNS: Record<keyof Settings, string> = {
  timezone: 'timezone',
  theme: 'theme',
  columns: 'columns',
  textSize: 'text_size',
  spacing: 'spacing',
  showCompleted: 'show_completed',
  ruledLines: 'ruled_lines',
  polishHolidays: 'polish_holidays',
  calendars: 'calendars',
  swipeTasks: 'swipe_tasks',
  bulletStyle: 'bullet_style',
  dayLabels: 'day_labels',
  startOn: 'start_on',
  accent: 'accent',
  listsCollapsed: 'lists_collapsed',
  listsHeight: 'lists_height',
};

export function updateSettings(
  db: Db,
  patch: { [K in keyof SettingsPatch]?: SettingsPatch[K] | undefined },
): Settings {
  const entries = Object.entries(patch).filter(([, v]) => v !== undefined) as [
    keyof Settings,
    Settings[keyof Settings],
  ][];
  if (entries.length > 0) {
    const assignments = entries.map(([key]) => `${COLUMNS[key]} = ?`).join(', ');
    const values = entries.map(([, v]) =>
      typeof v === 'boolean' ? (v ? 1 : 0) : typeof v === 'object' ? JSON.stringify(v) : v,
    );
    db.prepare(`UPDATE settings SET ${assignments} WHERE id = 1`).run(...values);
  }
  return getSettings(db);
}
