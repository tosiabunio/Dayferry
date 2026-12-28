import { findMatch } from '@dayferry/domain';
import type { ReactNode } from 'react';
import { mayHaveMarks, parseBlocks, parseInline, type Inline } from './markdown.ts';

/** Links open in a new tab, and a click on one does not also edit the to-do around it. */
function renderInline(nodes: Inline[]): ReactNode[] {
  return nodes.map((node, i) => {
    switch (node.type) {
      case 'text':
        return node.text;
      case 'code':
        return <code key={i}>{node.text}</code>;
      case 'strong':
        return <strong key={i}>{renderInline(node.children)}</strong>;
      case 'em':
        return <em key={i}>{renderInline(node.children)}</em>;
      case 'del':
        return <del key={i}>{renderInline(node.children)}</del>;
      case 'link':
        return (
          <a
            key={i}
            href={node.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            {renderInline(node.children)}
          </a>
        );
    }
  });
}

/** One line of text with its inline marks. */
export function InlineMarkdown({ text }: { text: string }) {
  return <>{mayHaveMarks(text) ? renderInline(parseInline(text)) : text}</>;
}

/** Lines with inline marks, broken where the source broke them. */
function Lines({ lines }: { lines: string[] }) {
  return (
    <>
      {lines.map((line, i) => (
        <span key={i}>
          {i > 0 && <br />}
          <InlineMarkdown text={line} />
        </span>
      ))}
    </>
  );
}

/** Notes, with their paragraphs, headings, lists, quotes, and code. */
export function NotesMarkdown({
  text,
  onCheck,
}: {
  text: string;
  onCheck: (index: number, checked: boolean) => void;
}) {
  let next = 0;
  return (
    <div className="notes">
      {parseBlocks(text).map((block, i) => {
        switch (block.type) {
          case 'paragraph':
            return (
              <p key={i}>
                <Lines lines={block.lines} />
              </p>
            );
          case 'heading': {
            const Tag = (['h3', 'h4', 'h5'] as const)[block.level - 1]!;
            return (
              <Tag key={i}>
                <InlineMarkdown text={block.text} />
              </Tag>
            );
          }
          case 'list': {
            const Tag = block.ordered ? 'ol' : 'ul';
            return (
              <Tag key={i}>
                {block.items.map((item, j) => {
                  const index = item.checked === null ? -1 : next++;
                  return (
                    <li key={j} className={item.checked === null ? undefined : 'notes__task'}>
                      {item.checked !== null && (
                        <input
                          type="checkbox"
                          checked={item.checked}
                          aria-label={item.lines.join(' ')}
                          onChange={(e) => onCheck(index, e.currentTarget.checked)}
                        />
                      )}
                      <Lines lines={item.lines} />
                    </li>
                  );
                })}
              </Tag>
            );
          }
          case 'quote':
            return (
              <blockquote key={i}>
                <Lines lines={block.lines} />
              </blockquote>
            );
          case 'code':
            return (
              <pre key={i}>
                <code>{block.text}</code>
              </pre>
            );
          case 'rule':
            return <hr key={i} />;
        }
      })}
    </div>
  );
}

/** Text with the first place it matches a search marked. */
export function Highlight({ text, query }: { text: string; query: string }) {
  const at = findMatch(text, query);
  if (at < 0) return <>{text}</>;
  const end = at + query.trim().length;
  return (
    <>
      {text.slice(0, at)}
      <mark>{text.slice(at, end)}</mark>
      {text.slice(end)}
    </>
  );
}
