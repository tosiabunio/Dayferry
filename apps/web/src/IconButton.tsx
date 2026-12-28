import type { ComponentPropsWithRef, ReactNode } from 'react';

/** A small square button showing only an icon; `label` names it for screen readers and tooltips. */
export function IconButton({
  label,
  children,
  className,
  ...rest
}: { label: string; children: ReactNode } & ComponentPropsWithRef<'button'>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`icon-button${className ? ` ${className}` : ''}`}
      {...rest}
    >
      {children}
    </button>
  );
}
