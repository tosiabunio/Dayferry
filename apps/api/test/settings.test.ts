import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { devSignIn, startApp, type TestApp } from './helpers.ts';

let t: TestApp;
let cookie: string;

beforeEach(async () => {
  t = await startApp({ DEV_SIGN_IN: 'true' });
  cookie = await devSignIn(t);
});
afterEach(async () => {
  await t.close();
});

const patch = (payload: object) =>
  t.app.inject({ method: 'PATCH', url: '/api/settings', headers: { cookie }, payload });

describe('settings', () => {
  it('start with the defaults', async () => {
    const res = await t.app.inject({ url: '/api/settings', headers: { cookie } });
    expect(res.json()).toEqual({
      timezone: 'Europe/Warsaw',
      theme: 'dark',
      columns: 5,
      textSize: 'm',
      spacing: 'm',
      showCompleted: true,
      ruledLines: true,
      polishHolidays: true,
      calendars: [],
      swipeTasks: false,
      bulletStyle: 'plain',
      dayLabels: {},
      startOn: 'today',
      accent: '',
      listsCollapsed: false,
      listsHeight: 260,
    });
  });

  it('change only what is sent, and keep it', async () => {
    const res = await patch({ columns: 3, theme: 'light', showCompleted: false });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ columns: 3, theme: 'light', showCompleted: false });
    const again = await t.app.inject({ url: '/api/settings', headers: { cookie } });
    expect(again.json()).toMatchObject({ columns: 3, theme: 'light', timezone: 'Europe/Warsaw' });
  });

  it('refuse values outside their choices', async () => {
    for (const payload of [
      {},
      { columns: 4 },
      { theme: 'blue' },
      { timezone: 'Mars/Olympus_Mons' },
      { accent: 'orange' },
      { unknown: true },
      { showCompleted: 'no' },
    ]) {
      const res = await patch(payload);
      expect(res.statusCode, JSON.stringify(payload)).toBe(400);
    }
  });
});

it('merges independent label edits, retrying creates and deletions by ID', async () => {
  const id = crypto.randomUUID(),
    other = crypto.randomUUID();
  const value = { date: '2026-01-04', title: 'Anna', kind: 'birthday', yearly: true };
  const save = () => patch({ labelChange: { id, value } });
  expect((await save()).statusCode).toBe(200);
  await patch({ labelChange: { id: other, value: { ...value, title: 'Bob' } } });
  expect((await save()).json().dayLabels).toEqual({
    [id]: value,
    [other]: { ...value, title: 'Bob' },
  });
  await patch({ labelChange: { id, value: null } });
  expect((await patch({ labelChange: { id, value: null } })).json().dayLabels).toEqual({
    [other]: { ...value, title: 'Bob' },
  });
  expect(
    (await patch({ polishHolidays: false, swipeTasks: true, bulletStyle: 'square' })).json(),
  ).toMatchObject({ polishHolidays: false, swipeTasks: true, bulletStyle: 'square' });
});
it('rejects invalid labels and styling without applying the rest', async () => {
  const id = crypto.randomUUID();
  const value = { date: '2026-02-28', title: 'Anna', kind: 'birthday', yearly: true };
  for (const invalid of [
    { date: '2025-02-29' },
    { title: ' ' },
    { title: 'a'.repeat(101) },
    { kind: 'other' },
    { yearly: false },
  ]) {
    expect(
      (await patch({ swipeTasks: true, labelChange: { id, value: { ...value, ...invalid } } }))
        .statusCode,
    ).toBe(400);
  }
  expect((await patch({ bulletStyle: 'triangle' })).statusCode).toBe(400);
  expect((await patch({ polishHolidays: false })).json()).toMatchObject({
    swipeTasks: false,
    dayLabels: {},
  });
});
