import { expect, it } from 'vitest';
import { editItem, checklist, setChecked } from '../src/checklist.ts';
it('preserves line endings, formatting, nested text and code fences', () => {
  const s =
    '1. [X] One\r\n   details\r\n~~~\r\n- [ ] **Two**\r\n' +
    '```\n- [ ] not a task\n```\n> - [ ] quoted';
  expect(checklist(s).map((i) => i.text)).toEqual(['One', '**Two**']);
  expect(setChecked(s, 1, true)).toBe(s.replace(' ] **', 'x] **'));
  expect(setChecked(s, 'all', false)).toBe(s.replace('[X]', '[ ]'));
  expect(setChecked(s, 5, false)).toBe(s);
});
it('addresses duplicate items by their position', () => {
  expect(setChecked('- [ ] Run\n- [ ] Run', 1, true)).toBe('- [ ] Run\n- [x] Run');
});

it('moves multiline items and preserves headings, numbered markers, prose, code and CRLF', () => {
  const s =
    '## Plan\r\n1. [x] A\r\n   detail\r\n\r\nContext\r\n- [ ] **B**\r\n' +
    '\x60\x60\x60\n- [x] code\n\x60\x60\x60';
  const moved = editItem(s, { action: 'move', index: 0, to: 1 });
  expect(moved).toBe(
    s
      .replace('1. [x] A\r\n   detail', '1. [ ] **B**')
      .replace('- [ ] **B**', '- [x] A\r\n   detail'),
  );
  const renamed = editItem(moved, { action: 'rename', index: 1, value: 'new' });
  expect(renamed).toContain('- [x] new\r\n   detail');
  const added = editItem(renamed, { action: 'add', index: 1, value: 'C' });
  expect(added).toContain('detail\r\n- [ ] C\r\n');
  expect(editItem(added, { action: 'delete', index: 2 })).toBe(renamed);
  expect(editItem(renamed, { action: 'delete', index: 1 })).not.toContain('detail');
});
it('adds a first item but rejects multiline titles and invalid targets', () => {
  const s = editItem('Hello', { action: 'add', index: 0, value: 'Hi' });
  expect(s).toBe('Hello\n\n- [ ] Hi');
  expect(editItem(s, { action: 'rename', index: 0, value: 'a\nb' })).toBe(s);
  expect(editItem(s, { action: 'move', index: 0, to: 4 })).toBe(s);
});
