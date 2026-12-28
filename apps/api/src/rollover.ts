import { rolloverPositions, type CalendarDate, type Unfinished } from '@dayferry/domain';
import { stamp, type Db } from './db.ts';

/**
 * Moves the unfinished to-dos of earlier days to the top of today, once a day: the first load
 * of a new day does it, and later ones find `last_rollover` already at today. Done to-dos stay
 * where they were done, and so do heading and divider rows (see `rowKind`), which cannot be done. Returns the days that changed, or nothing if none did.
 *
 * The transaction takes the write lock before reading, so two loads at the same moment cannot
 * both roll the same to-dos over.
 */
export function rollOver(db: Db, today: CalendarDate, now: Date): CalendarDate[] {
  return db
    .transaction((): CalendarDate[] => {
      const last = db
        .prepare<[], { last_rollover: string | null }>(
          'SELECT last_rollover FROM settings WHERE id = 1',
        )
        .get()?.last_rollover;
      if (last && last >= today) return [];

      const unfinished = db
        .prepare<[string], Unfinished>(
          `SELECT id, day, position, created_at AS createdAt FROM todos
            WHERE day < ? AND done = 0 AND deleted_at IS NULL
              AND text <> '---' AND substr(text, 1, 2) <> '# '`,
        )
        .all(today);
      const firstToday =
        db
          .prepare<[string], { position: string }>(
            `SELECT position FROM todos WHERE day = ? AND deleted_at IS NULL
              ORDER BY position, created_at, id LIMIT 1`,
          )
          .get(today)?.position ?? null;

      const at = stamp(now);
      const move = db.prepare(
        'UPDATE todos SET day = ?, position = ?, updated_at = ? WHERE id = ?',
      );
      for (const placed of rolloverPositions(unfinished, firstToday))
        move.run(today, placed.position, at, placed.id);
      db.prepare('UPDATE settings SET last_rollover = ? WHERE id = 1').run(today);

      if (unfinished.length === 0) return [];
      return [...new Set([...unfinished.map((u) => u.day), today])].sort();
    })
    .immediate();
}
