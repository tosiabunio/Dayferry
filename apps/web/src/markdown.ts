/**
 * The small part of Markdown that Dayferry reads. To-dos take inline marks: **bold**, *italic*,
 * ~~struck~~, `code`, [links](https://example.com), and bare web addresses. Notes take those and
 * paragraphs, headings, lists (with [ ] and [x] boxes), quotes, code blocks, and rules.
 *
 * It parses into plain data that React renders as elements, so there is no HTML anywhere and
 * nothing to sanitize but link targets: only http, https, and mailto links are made.
 */

export type Inline =
  | { type: 'text'; text: string }
  | { type: 'code'; text: string }
  | { type: 'strong' | 'em' | 'del'; children: Inline[] }
  | { type: 'link'; href: string; children: Inline[] };

/** A link target that is safe to follow, or null. `www.` addresses get https. */
export function safeHref(raw: string): string | null {
  const href = raw.trim();
  if (/^www\.\S+\.\S+/i.test(href)) return `https://${href}`;
  try {
    const url = new URL(href);
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? href : null;
  } catch {
    return null;
  }
}

/** Whether text may hold any mark at all; most to-dos do not, and skip the parser. */
export const mayHaveMarks = (text: string): boolean => /[*_`~[\\]|https?:\/\/|www\./i.test(text);

const ESCAPABLE = /[\\`*_~[\]()#>!.+-]/;
const DELIMITERS = [
  ['**', 'strong'],
  ['__', 'strong'],
  ['~~', 'del'],
  ['*', 'em'],
  ['_', 'em'],
] as const;
const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c);
const isWordChar = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c);

/**
 * Where the delimiter that closes one whose content starts at `from` is, or -1; the content is
 * never empty. Code spans and
 * escapes in between are skipped, and a single `*` does not close at half of a `**`.
 */
function findClose(src: string, from: number, d: string): number {
  for (let j = from + 1; j < src.length; j++) {
    const c = src[j];
    if (c === '\\') {
      j++;
      continue;
    }
    if (c === '`') {
      const end = src.indexOf('`', j + 1);
      if (end > j) j = end;
      continue;
    }
    if (!src.startsWith(d, j) || isSpace(src[j - 1])) continue;
    if (d.length === 1 && (src[j + 1] === d || src[j - 1] === d)) continue;
    if (d[0] === '_' && isWordChar(src[j + d.length])) continue;
    // Of a run like `***`, the last pair closes `**`, leaving the first `*` to the inside.
    let k = j;
    if (d.length === 2) while (src[k + 2] === d[0]) k++;
    return k;
  }
  return -1;
}

/** A `[label](target)` at `i`, if its target is safe. */
function matchLink(src: string, i: number): { label: string; href: string; end: number } | null {
  let depth = 0;
  let close = -1;
  for (let j = i; j < src.length; j++) {
    if (src[j] === '\\') j++;
    else if (src[j] === '[') depth++;
    else if (src[j] === ']' && --depth === 0) {
      close = j;
      break;
    }
  }
  if (close < 0 || src[close + 1] !== '(') return null;
  const end = src.indexOf(')', close + 2);
  if (end < 0) return null;
  const href = safeHref(src.slice(close + 2, end));
  if (!href || close === i + 1) return null;
  return { label: src.slice(i + 1, close), href, end: end + 1 };
}

/** A bare web address at `i`, without the punctuation that ends a sentence after it. */
function matchBareUrl(src: string, i: number): { href: string; text: string; end: number } | null {
  if (i > 0 && !/[\s(]/.test(src[i - 1]!)) return null;
  const found = /^(?:https?:\/\/|www\.)[^\s<>]+/i.exec(src.slice(i));
  if (!found) return null;
  let text = found[0];
  for (;;) {
    const last = text.at(-1)!;
    const unbalanced = last === ')' && text.split('(').length < text.split(')').length;
    if (/[.,;:!?'"]/.test(last) || unbalanced) text = text.slice(0, -1);
    else break;
  }
  const href = safeHref(text);
  return href ? { href, text, end: i + text.length } : null;
}

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let text = '';
  const flush = () => {
    if (text) out.push({ type: 'text', text });
    text = '';
  };
  let i = 0;
  scan: while (i < src.length) {
    const c = src[i]!;
    if (c === '\\' && ESCAPABLE.test(src[i + 1] ?? '')) {
      text += src[i + 1];
      i += 2;
      continue;
    }
    if (c === '`') {
      const end = src.indexOf('`', i + 1);
      if (end > i + 1) {
        flush();
        out.push({ type: 'code', text: src.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    if (c === '[') {
      const link = matchLink(src, i);
      if (link) {
        flush();
        out.push({ type: 'link', href: link.href, children: parseInline(link.label) });
        i = link.end;
        continue;
      }
    }
    if (c === 'h' || c === 'H' || c === 'w' || c === 'W') {
      const url = matchBareUrl(src, i);
      if (url) {
        flush();
        out.push({ type: 'link', href: url.href, children: [{ type: 'text', text: url.text }] });
        i = url.end;
        continue;
      }
    }
    for (const [d, type] of DELIMITERS) {
      if (!src.startsWith(d, i) || isSpace(src[i + d.length])) continue;
      if (d[0] === '_' && isWordChar(src[i - 1])) continue;
      const end = findClose(src, i + d.length, d);
      if (end < 0) continue;
      flush();
      out.push({ type, children: parseInline(src.slice(i + d.length, end)) });
      i = end + d.length;
      continue scan;
    }
    text += c;
    i++;
  }
  flush();
  return out;
}

export { parseBlocks, type Block, type ListItem } from '@dayferry/domain';
