import { HIGHLIGHTS, type Highlight } from '@dayferry/domain';
import { Check, Ban } from 'lucide-react';
import { msg } from './i18n.ts';
import { useModal } from './modal.ts';

const names = {
  yellow: 'Yellow',
  orange: 'Orange',
  pink: 'Pink',
  purple: 'Purple',
  blue: 'Blue',
  green: 'Green',
} as const;
export function HighlightPicker({
  value,
  onChange,
}: {
  value: Highlight | null;
  onChange: (color: Highlight | null) => void;
}) {
  return (
    <div className="highlights" role="group" aria-label={msg('Highlight')}>
      {[null, ...HIGHLIGHTS].map((color) => {
        const label = color ? msg(names[color]) : msg('No highlight');
        return (
          <button
            type="button"
            key={color ?? 'none'}
            title={label}
            aria-label={label}
            aria-pressed={value === color}
            data-highlight={color}
            onClick={() => onChange(color)}
          >
            {color === null ? <Ban size={15} /> : value === color ? <Check size={15} /> : null}
          </button>
        );
      })}
    </div>
  );
}

export function HighlightDialog({
  value,
  onChange,
  onClose,
}: {
  value: Highlight | null;
  onChange: (color: Highlight | null) => void;
  onClose: () => void;
}) {
  const ref = useModal();
  return (
    <dialog
      className="dialog highlight-dialog"
      ref={ref}
      aria-label={msg('Highlight')}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <h2 className="dialog__title">{msg('Highlight')}</h2>
      <HighlightPicker
        value={value}
        onChange={(color) => {
          onChange(color);
          onClose();
        }}
      />
      <div className="dialog__actions">
        <button type="button" className="button" onClick={onClose}>
          {msg('Cancel')}
        </button>
      </div>
    </dialog>
  );
}
