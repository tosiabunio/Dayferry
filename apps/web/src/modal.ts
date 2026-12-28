import { useLayoutEffect, useRef } from 'react';

/**
 * A `<dialog>` shown as a modal while the component that renders it is mounted.
 *
 * showModal gives the focus to the first control inside, whatever React's autoFocus said, so an
 * element marked `data-autofocus` is focused after it instead. The dialog is closed before React
 * removes it, which gives the focus back to where it was before.
 */
export function useModal() {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!el.open) el.showModal();
    el.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => el.close();
  }, []);
  return ref;
}
