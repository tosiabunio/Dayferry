import { readFileSync } from 'node:fs';
import { URLSearchParams } from 'node:url';

// Only these operations can be requested. Never accept a URL or arbitrary HTTP headers.
const operations = {
  today: ['GET', '/days', 'Use the owner’s time zone.'],
  days: ['GET', '/days', 'from, to (YYYY-MM-DD)'],
  search: ['GET', '/search', 'q'],
  lists: ['GET', '/lists', ''],
  rules: ['GET', '/rules', ''],
  settings: ['GET', '/settings', ''],
  trash: ['GET', '/trash', ''],
  export: ['GET', '/export', ''],
  preview: ['POST', '/import/preview', 'file (export object), preferences (boolean)'],
  import: ['POST', '/import', 'file, preferences, confirmation from preview'],
  add: ['POST', '/todos', 'text, day or listId, optional highlight and id (UUID for retries)'],
  edit: ['PATCH', '/todos/:id', 'id, one or more of text, notes, highlight, done'],
  move: ['POST', '/todos/:id/move', 'id, day or listId, after (task UUID or null for first)'],
  delete: ['DELETE', '/todos/:id', 'id'],
  restore: ['POST', '/todos/:id/restore', 'id'],
  addTab: ['POST', '/tabs', 'name, optional id'],
  addList: ['POST', '/lists', 'tabId, name, optional id'],
  renameTab: ['PATCH', '/tabs/:id', 'id, name'],
  renameList: ['PATCH', '/lists/:id', 'id, name'],
  moveList: ['POST', '/lists/:id/move', 'id, tabId, after (list UUID or null)'],
  moveTab: ['POST', '/tabs/:id/move', 'id, after (tab UUID or null)'],
  editRule: [
    'PATCH',
    '/rules/:id',
    'id plus text, notes, highlight, unit, every, weekdays, startDate or endDate. Optional scope all or future (with fromOccurrence and splitId)',
  ],
  preferences: ['PATCH', '/settings', 'one or more settings fields'],
  addRule: [
    'POST',
    '/rules',
    'text, unit, every, startDate, optional weekdays, notes, highlight, endDate, sourceTodoId and id',
  ],
};
const writes = (name) => operations[name][0] !== 'GET' && name !== 'preview';

async function main() {
  const [name = 'help', ...args] = process.argv.slice(2);
  if (name === 'help')
    return {
      usage: 'node scripts/agent.mjs COMMAND [JSON or - for stdin] [--write]',
      commands: Object.entries(operations).map(([command, [, , input]]) => ({
        command,
        input,
        write: writes(command),
      })),
    };
  if (!Object.hasOwn(operations, name)) throw new Error('Unknown command. Run help.');
  const write = args.at(-1) === '--write';
  if (write) args.pop();
  if (writes(name) && !write) throw new Error('This command requires --write.');
  if (args.length > 1) throw new Error('Expected one JSON object.');
  const input = JSON.parse(args[0] === '-' ? readFileSync(0, 'utf8') : (args[0] ?? '{}'));
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new Error('Expected a JSON object.');
  const [method, route] = operations[name];
  let path = route;
  if (path.includes(':id')) {
    if (typeof input.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(input.id))
      throw new Error('Expected a UUID.');
    path = path.replace(':id', input.id);
    delete input.id;
  }
  const keys = Object.keys(input);
  if (method === 'GET') {
    const allowed = name === 'days' ? ['from', 'to'] : name === 'search' ? ['q'] : [];
    if (keys.length !== allowed.length || allowed.some((k) => typeof input[k] !== 'string'))
      throw new Error('Invalid query. Run help.');
    if (keys.length) path += '?' + new URLSearchParams(input);
  }
  if ((name === 'delete' || name === 'restore') && keys.length)
    throw new Error('Expected only id.');
  const port = process.env.DAYFERRY_PORT ?? process.env.MY2DO_PORT ?? '3000';
  if (!/^\d{1,5}$/.test(port) || Number(port) > 65535 || Number(port) < 1)
    throw new Error('Invalid DAYFERRY_PORT.');
  const base = 'http://127.0.0.1:' + port + '/api';
  let cookie = '';
  async function call(url, verb = 'GET', body) {
    const response = await globalThis.fetch(base + url, {
      method: verb,
      redirect: 'error',
      signal: globalThis.AbortSignal.timeout(30000),
      headers: {
        ...(cookie ? { cookie } : {}),
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error('HTTP ' + response.status + ' ' + (error.message ?? response.statusText));
    }
    if (url === '/auth/dev/sign-in') {
      cookie = response.headers.get('set-cookie')?.split(';')[0];
      if (!cookie) throw new Error('Development sign-in failed.');
    }
    return response.status === 204 ? null : response.json();
  }
  await call('/auth/dev/sign-in', 'POST');
  try {
    if (name === 'today') {
      const { timezone } = await call('/settings');
      const day = new Intl.DateTimeFormat('sv-SE', { timeZone: timezone }).format(new Date());
      path += '?from=' + day + '&to=' + day;
    }
    return await call(path, method, method === 'GET' || !keys.length ? undefined : input);
  } finally {
    // A cleanup error must not turn a successful write into an apparent failure.
    await call('/auth/sign-out', 'POST').catch(() =>
      console.error(JSON.stringify({ warning: 'Session cleanup failed.' })),
    );
  }
}
try {
  console.log(JSON.stringify({ ok: true, data: await main() }));
} catch (error) {
  console.log(
    JSON.stringify({
      ok: false,
      error: error instanceof SyntaxError ? 'Invalid JSON.' : error.message,
    }),
  );
  process.exitCode = 1;
}
