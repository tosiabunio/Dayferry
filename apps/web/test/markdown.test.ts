import { describe, expect, it } from 'vitest';
import { mayHaveMarks, parseBlocks, parseInline, safeHref, type Inline } from '../src/markdown.ts';

const text = (t: string): Inline => ({ type: 'text', text: t });

describe('inline marks', () => {
  it('reads bold, italic, struck, and code', () => {
    expect(parseInline('a **bold** b *it* c ~~gone~~ d `x * y`')).toEqual([
      text('a '),
      { type: 'strong', children: [text('bold')] },
      text(' b '),
      { type: 'em', children: [text('it')] },
      text(' c '),
      { type: 'del', children: [text('gone')] },
      text(' d '),
      { type: 'code', text: 'x * y' },
    ]);
  });

  it('nests marks', () => {
    expect(parseInline('*a **b** c*')).toEqual([
      { type: 'em', children: [text('a '), { type: 'strong', children: [text('b')] }, text(' c')] },
    ]);
    expect(parseInline('***both***')).toEqual([
      { type: 'strong', children: [{ type: 'em', children: [text('both')] }] },
    ]);
  });

  it('leaves alone what only looks like a mark', () => {
    for (const plain of [
      '2 * 3 * 4',
      'snake_case_name',
      '****',
      '* not a list here',
      'a lone ` tick',
      'price: $5 [approx]',
    ])
      expect(parseInline(plain)).toEqual([text(plain)]);
    expect(parseInline('\\*not italic\\*')).toEqual([text('*not italic*')]);
  });

  it('makes links of safe targets only', () => {
    expect(parseInline('see [the docs](https://example.com/a?b=1) now')).toEqual([
      text('see '),
      { type: 'link', href: 'https://example.com/a?b=1', children: [text('the docs')] },
      text(' now'),
    ]);
    expect(parseInline('[evil](javascript:alert(1))')).toEqual([
      text('[evil](javascript:alert(1))'),
    ]);
    expect(parseInline('[**bold** link](www.example.com)')).toEqual([
      {
        type: 'link',
        href: 'https://www.example.com',
        children: [{ type: 'strong', children: [text('bold')] }, text(' link')],
      },
    ]);
  });

  it('finds bare web addresses, without the sentence’s punctuation', () => {
    expect(parseInline('Read https://example.com/page, then www.example.org.')).toEqual([
      text('Read '),
      {
        type: 'link',
        href: 'https://example.com/page',
        children: [text('https://example.com/page')],
      },
      text(', then '),
      { type: 'link', href: 'https://www.example.org', children: [text('www.example.org')] },
      text('.'),
    ]);
    expect(parseInline('(see https://en.wikipedia.org/wiki/Foo_(bar))')).toEqual([
      text('(see '),
      {
        type: 'link',
        href: 'https://en.wikipedia.org/wiki/Foo_(bar)',
        children: [text('https://en.wikipedia.org/wiki/Foo_(bar)')],
      },
      text(')'),
    ]);
  });

  it('says when text cannot hold a mark', () => {
    expect(mayHaveMarks('Buy milk and bread')).toBe(false);
    expect(mayHaveMarks('Buy *milk*')).toBe(true);
    expect(mayHaveMarks('See www.example.com')).toBe(true);
  });

  it('checks link targets', () => {
    expect(safeHref('mailto:me@example.com')).toBe('mailto:me@example.com');
    expect(safeHref('https://example.com')).toBe('https://example.com');
    expect(safeHref('data:text/html,hi')).toBeNull();
    expect(safeHref('not a url')).toBeNull();
  });
});

describe('blocks in notes', () => {
  it('reads paragraphs, headings, lists, quotes, code, and rules', () => {
    const notes = [
      '# Plan',
      'First line',
      'second line',
      '',
      '- one',
      '- [x] done',
      '  more about done',
      '- [ ] open',
      '',
      '1. first',
      '2) second',
      '',
      '> quoted',
      '> still',
      '',
      '```',
      '**not bold**',
      '```',
      'Text before a rule',
      '---',
      '#### Small',
    ].join('\n');
    expect(parseBlocks(notes)).toEqual([
      { type: 'heading', level: 1, text: 'Plan' },
      { type: 'paragraph', lines: ['First line', 'second line'] },
      {
        type: 'list',
        ordered: false,
        items: [
          { lines: ['one'], checked: null },
          { lines: ['done', 'more about done'], checked: true },
          { lines: ['open'], checked: false },
        ],
      },
      {
        type: 'list',
        ordered: true,
        items: [
          { lines: ['first'], checked: null },
          { lines: ['second'], checked: null },
        ],
      },
      { type: 'quote', lines: ['quoted', 'still'] },
      { type: 'code', text: '**not bold**' },
      { type: 'paragraph', lines: ['Text before a rule'] },
      { type: 'rule' },
      { type: 'heading', level: 3, text: 'Small' },
    ]);
  });

  it('reads nothing from nothing', () => {
    expect(parseBlocks('')).toEqual([]);
    expect(parseBlocks('\n\n  \n')).toEqual([]);
  });
});
