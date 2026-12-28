import { flushSync } from 'react-dom';
import { Bold, Italic, Link, Heading, List, ListChecks } from 'lucide-react';
import type { KeyboardEvent, RefObject } from 'react';
import { msg } from './i18n.ts';
import { formatSelection, type Format } from './format.ts';

type Field = HTMLTextAreaElement | HTMLInputElement;
function apply(field: Field, format: Format, update: (value: string) => void) {
  const result = formatSelection(
    field.value,
    field.selectionStart ?? 0,
    field.selectionEnd ?? 0,
    format,
  );
  if (field.maxLength >= 0 && result.text.length > field.maxLength) return;
  field.focus();
  // Apply the selection before another key can change it.
  flushSync(() => update(result.text));
  if (field.isConnected && field.value === result.text)
    field.setSelectionRange(result.start, result.end);
}
export function formatShortcut(event: KeyboardEvent<Field>, update: (value: string) => void) {
  if (
    event.nativeEvent.isComposing ||
    event.altKey ||
    event.shiftKey ||
    !(event.metaKey || event.ctrlKey)
  )
    return false;
  const key = event.key.toLowerCase();
  if (key !== 'b' && key !== 'i' && key !== 'k') return false;
  event.preventDefault();
  apply(event.currentTarget, key === 'b' ? 'Bold' : key === 'i' ? 'Italic' : 'Link', update);
  return true;
}

const icons = { Bold, Italic, Link, Heading, Bullets: List, Checklist: ListChecks };
export function FormatBar({
  field,
  update,
  notes = false,
}: {
  field: RefObject<HTMLTextAreaElement | null>;
  update: (value: string) => void;
  notes?: boolean;
}) {
  return (
    <div role="group" aria-label={msg('Format text')} className="format-bar">
      {(Object.keys(icons) as Format[]).map((name) => {
        if (!notes && name === 'Checklist') return null;
        const Icon = icons[name];
        return (
          <button
            key={name}
            type="button"
            aria-label={msg(name)}
            title={msg(name)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (field.current) apply(field.current, name, update);
            }}
          >
            <Icon size={16} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
