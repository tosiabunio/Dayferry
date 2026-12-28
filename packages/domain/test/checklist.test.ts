import { expect, it } from 'vitest';
import { checklist, setChecked } from '../src/checklist.ts';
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
