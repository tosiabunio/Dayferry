import { expect, it } from 'vitest';
import { memoryStore } from '../src/device.ts';
import { Outbox } from '../src/outbox.ts';

it('keeps a row pending until its last edit is acknowledged', async () => {
  const device = memoryStore();
  const queue = new Outbox(device, 'owner', null);
  const edit = { method: 'PATCH', url: '/api/todos/a' } as const;
  queue.enqueue('a', edit, () => {});
  queue.enqueue('a', edit);
  await queue.persist();
  const resumed = new Outbox(device, 'owner', null);
  await resumed.adopt(
    () => true,
    () => false,
    () => resumed.persist(),
  );
  expect(resumed.size).toBe(2);
  expect(resumed.first?.then).toBeUndefined();
  resumed.remove(resumed.first!);
  expect(resumed.isPending('a')).toBe(true);
  resumed.remove(resumed.first!);
  expect(resumed.isPending('a')).toBe(false);
  await resumed.persist();
  expect(await device.keys('outbox:')).toEqual([]);
});

it('merges abandoned queues by time after the write already in flight', async () => {
  const device = memoryStore();
  const change = { method: 'DELETE', url: '/api/todos/a' } as const;
  for (const [id, at] of [
    ['later', '2026-01-02'],
    ['earlier', '2026-01-01'],
  ] as const) {
    await device.set('outbox:' + id, { userId: 'owner', entries: [{ rowId: id, at, change }] });
  }
  const queue = new Outbox(device, 'owner', null);
  queue.enqueue('sending', change);
  queue.enqueue('local', change);
  await queue.adopt(
    () => true,
    () => true,
    () => queue.persist(),
  );
  expect(await device.keys('outbox:')).toHaveLength(1);
  const order = [];
  while (queue.first) {
    order.push(queue.first.rowId);
    queue.remove(queue.first);
  }
  expect(order).toEqual(['sending', 'earlier', 'later', 'local']);
});
