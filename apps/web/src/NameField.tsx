import { LIST_NAME_MAX } from '@dayferry/domain';
import { useState } from 'react';

/**
 * A name that turns into a field to rename it: Enter or leaving saves, Escape cancels. Used for
 * lists and tabs, and for naming a new one.
 */
export function NameField({
  initial,
  label,
  placeholder,
  className,
  onSave,
  onCancel,
}: {
  initial: string;
  /** The field's accessible name. */
  label: string;
  placeholder?: string;
  className?: string;
  onSave: (name: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initial);
  const [done, setDone] = useState(false);

  const finish = (save: boolean) => {
    if (done) return;
    setDone(true);
    if (save && value.trim()) onSave(value);
    else onCancel();
  };

  return (
    <input
      className={`name-field${className ? ` ${className}` : ''}`}
      value={value}
      aria-label={label}
      placeholder={placeholder}
      maxLength={LIST_NAME_MAX}
      autoComplete="off"
      enterKeyHint="done"
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
          e.preventDefault();
          finish(true);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          finish(false);
        }
      }}
      onBlur={() => finish(true)}
    />
  );
}
