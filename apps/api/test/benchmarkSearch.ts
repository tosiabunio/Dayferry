import { addDays, SEARCH_LIMIT } from '@dayferry/domain';
import assert from 'node:assert/strict';
import { search } from '../src/search.ts';
import { startApp } from './helpers.ts';

// Keep timing thresholds out of CI. Compare medians on the same machine and Node version.
const app = await startApp();
try {
  const insert = app.db.prepare(
    'INSERT INTO todos(id,day,position,text,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
  );
  const at = app.clock.now.toISOString();
  const note =
    'Zadzwonić do klienta i potwierdzić termin najbliższego spotkania, następnie zapisać ustalone szczegóły w kalendarzu. '.repeat(
      2,
    );
  app.db.transaction(() => {
    for (let i = 0; i < 5000; i++) {
      insert.run(
        String(i),
        addDays('2026-12-08', -Math.floor(i / 10)),
        'a' + (i % 10),
        'Sprawdzić dokumenty przed spotkaniem ' + i,
        i % 4 === 0 ? note : '',
        at,
        at,
      );
    }
  })();
  for (const [query, expected] of [
    ['nieobecna fraza', 0],
    ['dokumenty', SEARCH_LIMIT],
  ] as const) {
    const samples = [];
    for (let run = 0; run < 11; run++) {
      const start = performance.now();
      const result = search(app.db, query);
      samples.push(performance.now() - start);
      assert.equal(result.todos.length, expected);
      assert.equal(result.more, expected > 0);
    }
    const median = samples.sort((a, b) => a - b)[5]!;
    console.log(query, median.toFixed(1), 'ms');
  }
} finally {
  await app.close();
}
