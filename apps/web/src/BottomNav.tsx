import { msg } from './i18n.ts';
import { CalendarDays, ListTodo } from 'lucide-react';
import type { ReactNode } from 'react';

export type Screen = 'days' | 'lists';

/**
 * The phone's two screens, the days and the lists. A to-do carried over a button and held there
 * goes to that screen, so it can be dropped on the other side.
 */
export function BottomNav({
  screen,
  onChange,
}: {
  screen: Screen;
  onChange: (screen: Screen) => void;
}) {
  const item = (to: Screen, label: string, icon: ReactNode) => (
    <button
      type="button"
      className="bottom-nav__item"
      data-drag-switch={to}
      aria-current={screen === to ? 'page' : undefined}
      onClick={() => onChange(to)}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
  return (
    <nav className="bottom-nav" aria-label={msg('Screens')}>
      {item('days', msg('Days'), <CalendarDays size={20} aria-hidden="true" />)}
      {item('lists', msg('Lists'), <ListTodo size={20} aria-hidden="true" />)}
    </nav>
  );
}
