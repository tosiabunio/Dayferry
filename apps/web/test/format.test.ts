import { expect, it } from 'vitest';
import { formatSelection } from '../src/format.ts';

it.each(['Bold', 'Italic'] as const)('toggles %s around a selection', (format) => {
  const result = formatSelection('x abc!', 2, 5, format);
  expect(result.text.slice(result.start, result.end)).toBe('abc');
  expect(formatSelection(result.text, result.start, result.end, format)).toEqual({
    text: 'x abc!',
    start: 2,
    end: 5,
  });
});
it('selects the URL for replacement and positions a caret for empty emphasis', () => {
  expect(formatSelection('ABC', 0, 3, 'Link')).toEqual({
    text: '[ABC](https://)',
    start: 6,
    end: 14,
  });
  expect(formatSelection('a', 1, 1, 'Bold')).toEqual({ text: 'a****', start: 3, end: 3 });
});
it('changes only the lines selected and toggles list markers', () => {
  const r = formatSelection('a\nb\nc', 0, 4, 'Checklist');
  expect(r.text).toBe('- [ ] a\n- [ ] b\nc');
  expect(formatSelection(r.text, r.start, r.end, 'Checklist').text).toBe('a\nb\nc');
  expect(formatSelection('- a\nb', 1, 1, 'Heading').text).toBe('# a\nb');
});

it('removes italics independently of bold', () => {
  expect(formatSelection('***word***', 3, 7, 'Italic')).toEqual({
    text: '**word**',
    start: 2,
    end: 6,
  });
});
