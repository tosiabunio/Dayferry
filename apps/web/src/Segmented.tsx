import { useRef } from 'react';

export interface SegmentedOption<T> {
  value: T;
  /** What the option is called, for screen readers and as its text unless `text` is given. */
  label: string;
  text?: string;
}

/**
 * A row of options of which one is chosen, as a radio group: Tab reaches the chosen option and
 * the arrow keys choose another, the way a group of radio buttons works.
 */
export function Segmented<T extends string | number>({
  label,
  value,
  options,
  wide = false,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  /** Options sized to their words rather than square. */
  wide?: boolean;
  onChange: (value: T) => void;
}) {
  const buttons = useRef(new Map<T, HTMLButtonElement>());
  const chosen = options.some((o) => o.value === value) ? value : options[0]?.value;

  return (
    <div
      className="segmented"
      role="radiogroup"
      aria-label={label}
      onKeyDown={(e) => {
        const step =
          e.key === 'ArrowRight' || e.key === 'ArrowDown'
            ? 1
            : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
              ? -1
              : 0;
        if (!step || e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        const index = options.findIndex((o) => o.value === chosen);
        const next = options[(index + step + options.length) % options.length];
        if (!next) return;
        if (next.value !== value) onChange(next.value);
        buttons.current.get(next.value)?.focus();
      }}
    >
      {options.map((option) => (
        <button
          key={String(option.value)}
          ref={(el) => {
            if (el) buttons.current.set(option.value, el);
            else buttons.current.delete(option.value);
          }}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          aria-label={option.text === undefined ? undefined : option.label}
          tabIndex={option.value === chosen ? 0 : -1}
          className={`segmented__option${wide ? ' segmented__option--wide' : ''}`}
          onClick={() => {
            if (option.value !== value) onChange(option.value);
          }}
        >
          {option.text ?? option.label}
        </button>
      ))}
    </div>
  );
}
