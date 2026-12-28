export type Format = 'Bold' | 'Italic' | 'Link' | 'Heading' | 'Bullets' | 'Checklist';

export function formatSelection(text: string, start: number, end: number, format: Format) {
  const replace = (from: number, to: number, insert: string, offset: number, length: number) => ({
    text: text.slice(0, from) + insert + text.slice(to),
    start: from + offset,
    end: from + offset + length,
  });
  const selection = text.slice(start, end);
  if (format === 'Link') {
    const url = 'https://';
    return replace(
      start,
      end,
      '[' + selection + '](' + url + ')',
      selection ? selection.length + 3 : 1,
      selection ? url.length : 0,
    );
  }
  if (format === 'Bold' || format === 'Italic') {
    const mark = format === 'Bold' ? '**' : '*';
    const n = mark.length;
    const wrapped = text.slice(start - n, start) === mark && text.slice(end, end + n) === mark;
    const combined = text.slice(start - 3, start) === '***' && text.slice(end, end + 3) === '***';
    if (
      start >= n &&
      wrapped &&
      (n === 2 || combined || (text[start - 2] !== '*' && text[end + 1] !== '*'))
    )
      return replace(start - n, end + n, selection, 0, selection.length);
    return replace(start, end, mark + selection + mark, n, selection.length);
  }
  // Extend a partial selection to whole lines without touching the following line.
  const from = text.slice(0, start).lastIndexOf('\n') + 1;
  const newline = text.indexOf('\n', end > start && text[end - 1] === '\n' ? end - 1 : end);
  const to = newline === -1 ? text.length : newline;
  const prefix = format === 'Heading' ? '# ' : format === 'Checklist' ? '- [ ] ' : '- ';
  const lines = text.slice(from, to).split('\n');
  const marker = /^(?:#{1,3} |- \[[ xX]\] |- )/;
  const remove = lines.every((line) => line.match(marker)?.[0] === prefix);
  const result = lines.map((line) => (remove ? '' : prefix) + line.replace(marker, '')).join('\n');
  return replace(
    from,
    to,
    result,
    start === end ? result.length : 0,
    start === end ? 0 : result.length,
  );
}
