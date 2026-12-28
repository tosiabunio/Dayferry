export type Block =
  | { type: 'paragraph'; lines: string[] }
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'list'; ordered: boolean; items: ListItem[] }
  | { type: 'quote'; lines: string[] }
  | { type: 'code'; text: string }
  | { type: 'rule' };

export interface ListItem {
  lines: string[];
  /** For a `[ ]` or `[x]` item, whether it is ticked; null for a plain one. */
  checked: boolean | null;
}

const LIST_ITEM = /^(\s{0,3})([-*+]|\d{1,9}[.)])\s+(.*)$/;
const TASK = /^\[([ xX])\]\s+(.*)$/;
const RULE = /^([-*_])(\s*\1){2,}$/;

export function parseBlocks(
  src: string,
  onItem?: (line: number, checked: boolean, text: string) => void,
): Block[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const trimmed = line.trim();
    if (!trimmed) {
      i++;
      continue;
    }
    if (trimmed.startsWith('```')) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i]!.trim().startsWith('```')) code.push(lines[i++]!);
      i++;
      blocks.push({ type: 'code', text: code.join('\n') });
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (heading) {
      const level = Math.min(heading[1]!.length, 3) as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, text: heading[2]!.replace(/\s+#+\s*$/, '') });
      i++;
      continue;
    }
    if (RULE.test(trimmed)) {
      blocks.push({ type: 'rule' });
      i++;
      continue;
    }
    if (trimmed.startsWith('>')) {
      const quote: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith('>'))
        quote.push(lines[i++]!.trim().replace(/^>\s?/, ''));
      blocks.push({ type: 'quote', lines: quote });
      continue;
    }
    const first = LIST_ITEM.exec(line);
    if (first) {
      const ordered = /\d/.test(first[2]!);
      const items: ListItem[] = [];
      while (i < lines.length) {
        const item = LIST_ITEM.exec(lines[i]!);
        if (item && /\d/.test(item[2]!) === ordered) {
          const task = TASK.exec(item[3]!);
          if (task) onItem?.(i, task[1] !== ' ', task[2]!);
          items.push(
            task
              ? { lines: [task[2]!], checked: task[1] !== ' ' }
              : { lines: [item[3]!], checked: null },
          );
          i++;
        } else if (items.length > 0 && /^\s{2,}\S/.test(lines[i]!)) {
          items.at(-1)!.lines.push(lines[i++]!.trim());
        } else break;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }
    const paragraph: string[] = [];
    while (i < lines.length) {
      const next = lines[i]!;
      const t = next.trim();
      if (!t || t.startsWith('```') || t.startsWith('>') || /^#{1,6}\s/.test(t)) break;
      if (RULE.test(t)) break;
      if (paragraph.length > 0 && LIST_ITEM.test(next)) break;
      paragraph.push(t);
      i++;
    }
    blocks.push({ type: 'paragraph', lines: paragraph });
  }
  return blocks;
}

/** Only task markers recognised by the notes renderer count, including numbered lists. */
export function checklist(notes: string) {
  const items: { line: number; checked: boolean; text: string }[] = [];
  if (notes.includes('['))
    parseBlocks(notes, (line, checked, text) => items.push({ line, checked, text }));
  return items;
}

/** Preserve every other character, including CRLF, indentation and fenced code. */
export function setChecked(notes: string, index: number | 'all', checked: boolean) {
  const items = checklist(notes);
  if (index !== 'all' && !items[index]) return notes;
  const parts = notes.split(/(\r\n?|\n)/);
  for (const item of index === 'all' ? items : [items[index]!]) {
    if (item.checked === checked) continue;
    const n = item.line * 2;
    parts[n] = parts[n]!.replace(/\[[ xX]\]/, checked ? '[x]' : '[ ]');
  }
  return parts.join('');
}

export type ItemEdit =
  | { action: 'add'; value: string; index: number }
  | { action: 'rename'; index: number; value: string }
  | { action: 'delete'; index: number }
  | { action: 'move'; index: number; to: number };

/** Indices refer to parsed Markdown items. Move item contents, leaving prose, list markers and separators in place. */
export function editItem(notes: string, edit: ItemEdit): string {
  const items = checklist(notes);
  const parts = notes.split(/(\r\n?|\n)/);
  const index = edit.index;
  const item = items[index];
  const value = 'value' in edit ? edit.value.trim() : '';
  if ('value' in edit && (!value || /[\r\n]/.test(value))) return notes;
  const newline = parts[1] ?? '\n';
  if (edit.action === 'add') {
    if (!items.length && index === 0)
      return notes + (notes ? newline + newline : '') + '- [ ] ' + value;
    if (!item) return notes;
    const line = parts[item.line * 2]!;
    const prefix = line.slice(0, line.search(/\[[ xX]\]/));
    let at = item.line * 2;
    while (
      at + 2 < parts.length &&
      /^\s{2,}\S/.test(parts[at + 2]!) &&
      !LIST_ITEM.test(parts[at + 2]!)
    )
      at += 2;
    parts.splice(at + 1, 0, newline, prefix + '[ ] ' + value);
  } else if (!item) return notes;
  else if (edit.action === 'rename') {
    const at = item.line * 2;
    parts[at] = parts[at]!.slice(0, parts[at]!.length - item.text.length) + value;
  } else {
    const slots = items.map(({ line }) => {
      const start = line * 2;
      let end = start;
      while (
        end + 2 < parts.length &&
        /^\s{2,}\S/.test(parts[end + 2]!) &&
        !LIST_ITEM.test(parts[end + 2]!)
      )
        end += 2;
      const prefix = parts[start]!.search(/\[[ xX]\]/);
      return {
        start,
        end,
        prefix,
        body: parts
          .slice(start, end + 1)
          .join('')
          .slice(prefix),
      };
    });
    if (edit.action === 'delete') {
      const { start, end } = slots[index]!;
      if (end + 1 < parts.length) parts.splice(start, end - start + 2);
      else parts.splice(Math.max(0, start - 1));
    } else {
      if (!slots[edit.to]) return notes;
      const bodies = slots.map((s) => s.body);
      bodies.splice(edit.to, 0, ...bodies.splice(index, 1));
      for (let i = slots.length - 1; i >= 0; i--) {
        const { start, end, prefix } = slots[i]!;
        parts.splice(start, end - start + 1, parts[start]!.slice(0, prefix) + bodies[i]!);
      }
    }
  }
  return parts.join('');
}
