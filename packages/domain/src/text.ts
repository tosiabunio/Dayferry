/**
 * What the text of a to-do means beyond its words. A to-do whose text starts with `# ` is a
 * heading row, and one that is just `---` is a divider: neither can be done, and neither rolls
 * over. The server's rollover query says the same in SQL; the tests keep the two in step.
 */

export type RowKind = 'todo' | 'heading' | 'divider';

export const DIVIDER_TEXT = '---';
export const HEADING_PREFIX = '# ';

export function rowKind(text: string): RowKind {
  if (text === DIVIDER_TEXT) return 'divider';
  if (text.startsWith(HEADING_PREFIX) && text.length > HEADING_PREFIX.length) return 'heading';
  return 'todo';
}

/** The words of a heading row, without its `# `. */
export const headingText = (text: string): string => text.slice(HEADING_PREFIX.length).trim();

/** Letters that do not come apart into a base letter and a mark, folded by hand. */
const FOLDED: Record<string, string> = {
  ł: 'l',
  Ł: 'l',
  ø: 'o',
  Ø: 'o',
  đ: 'd',
  Đ: 'd',
  ß: 's',
  æ: 'a',
  Æ: 'a',
  œ: 'o',
  Œ: 'o',
};

/**
 * Text as search compares it: lower case and without accents, so "zolw" finds "Żółw". Each
 * UTF-16 unit folds to exactly one, so a match found in the folded text is at the same place in
 * the original, for highlighting.
 */
export function foldForSearch(text: string): string {
  if (!/[\u0080-\uffff]/.test(text)) return text.toLowerCase();
  // Fold each non-ASCII unit separately to preserve offsets and context-free case mapping.
  return text.replace(
    /[A-Z\u0080-\uffff]/g,
    (unit) => FOLDED[unit] ?? unit.normalize('NFD')[0]!.toLowerCase()[0]!,
  );
}

/** Prepare the query once for all titles and notes in a search. */
export function prepareSearch(query: string) {
  const q = foldForSearch(query.trim());
  return (text: string): number => (q ? foldForSearch(text).indexOf(q) : -1);
}

/** Where `query` is found in `text`, ignoring case and accents, or -1. */
export function findMatch(text: string, query: string): number {
  return prepareSearch(query)(text);
}
