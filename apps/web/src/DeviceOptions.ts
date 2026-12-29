import { useEffect, useState } from 'react';
import { prefersReducedMotion } from './viewport.ts';

export const badgeSupported = () =>
  typeof navigator.setAppBadge === 'function' && typeof navigator.clearAppBadge === 'function';
export function updateBadge(count: number) {
  if (badgeSupported())
    void (count ? navigator.setAppBadge(count) : navigator.clearAppBadge()).catch(() => {
      /* The browser may deny badge access. */
    });
}
function readOptions() {
  return {
    badge: localStorage.getItem('dayferry-badge') === '1',
    gestures: localStorage.getItem('dayferry-gestures') !== '0',
    animation: localStorage.getItem('dayferry-animation') ?? 'off',
  };
}
export type DeviceOptions = ReturnType<typeof readOptions>;
export function useDeviceOptions() {
  const [options, set] = useState(readOptions);
  useEffect(() => {
    const refresh = (event: StorageEvent) => {
      if (
        !event.key ||
        ['dayferry-badge', 'dayferry-gestures', 'dayferry-animation'].includes(event.key)
      )
        set(readOptions());
    };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);
  return [
    options,
    (patch: Partial<DeviceOptions>) => {
      for (const [name, value] of Object.entries(patch))
        localStorage.setItem(
          'dayferry-' + name,
          typeof value === 'boolean' ? (value ? '1' : '0') : value,
        );
      set({ ...options, ...patch });
    },
  ] as const;
}

export function celebrate(animation: string, lastToday: boolean, button: HTMLElement) {
  if (animation === 'off' || prefersReducedMotion()) return;
  const boat = animation === 'boat';
  if (boat && !lastToday) return;
  const mark = document.createElement('div');
  mark.className = boat ? 'paper-boat' : 'completion-tick';
  mark.ariaHidden = 'true';
  if (boat) {
    mark.innerHTML =
      '<svg viewBox="0 0 80 46" fill="currentColor"><path d="M5 22 40 30 75 22 60 41H20Z"/><path d="M17 22 40 3 63 22 40 27Z"/><path fill="var(--bg)" opacity=".32" d="M40 3V27L63 22ZM40 30V41H60L75 22Z"/></svg>';
  } else {
    const box = button.getBoundingClientRect();
    mark.style.left = box.left + box.width / 2 + 'px';
    mark.style.top = box.top + box.height / 2 + 'px';
    mark.textContent = '✓';
  }
  (button.closest('dialog') ?? document.body).append(mark);
  mark.addEventListener('animationend', () => mark.remove(), { once: true });
  setTimeout(() => mark.remove(), 2500);
}
