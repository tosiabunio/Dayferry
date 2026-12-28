import { MoreHorizontal } from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { IconButton } from './IconButton.tsx';

export interface MenuItem {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  danger?: boolean;
}

/** Room the panel needs, roughly, to open below its button or to the left of its right edge. */
const PANEL_HEIGHT = 310;
const PANEL_WIDTH = 180;
const GAP = 6;

/**
 * Where the panel goes: under the button, or over it when there is no room below, as at the foot
 * of the screen. It is fixed to the window, so no scrolling box around the button clips it.
 */
function placePanel(button: DOMRect): CSSProperties {
  const below = window.innerHeight - button.bottom;
  const up = below < PANEL_HEIGHT && button.top > below;
  const vertical = up
    ? { bottom: window.innerHeight - button.top + GAP }
    : { top: button.bottom + GAP };
  const horizontal =
    button.right < PANEL_WIDTH
      ? { left: button.left }
      : { right: document.documentElement.clientWidth - button.right };
  return {
    ...vertical,
    ...horizontal,
    maxHeight: Math.max(button.top, below) - 2 * GAP,
    overflowY: 'auto',
  };
}

/**
 * A "more" button with a short menu. Arrow keys move between the items, and Escape, a click
 * elsewhere, or scrolling closes it.
 */
export function MoreMenu({ label, items }: { label: string; items: MenuItem[] }) {
  const [place, setPlace] = useState<CSSProperties | null>(null);
  const open = place !== null;
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setPlace(null);
    };
    // The panel stays where it opened, so it closes when what is under it moves.
    const onMoved = (e: Event) => {
      if (!panel.current?.contains(e.target as Node)) setPlace(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('scroll', onMoved, true);
    window.addEventListener('resize', onMoved);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('scroll', onMoved, true);
      window.removeEventListener('resize', onMoved);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus();
  }, [open]);

  const close = () => {
    setPlace(null);
    button.current?.focus();
  };

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === 'Escape' || e.key === 'Tab') {
      if (e.key === 'Escape') e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const enabled = [
      ...(panel.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? []),
    ];
    const index = enabled.indexOf(document.activeElement as HTMLElement);
    const next = (index + (e.key === 'ArrowDown' ? 1 : -1) + enabled.length) % enabled.length;
    enabled[next]?.focus();
  };

  return (
    <div className="menu" ref={root}>
      <IconButton
        ref={button}
        label={label}
        className="icon-button--small"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => setPlace(open ? null : placePanel(e.currentTarget.getBoundingClientRect()))}
      >
        <MoreHorizontal size={16} />
      </IconButton>
      {place && (
        <div
          ref={panel}
          className="menu__panel menu__panel--fixed"
          style={place}
          role="menu"
          aria-label={label}
          onKeyDown={onKeyDown}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={`menu__item${item.danger ? ' menu__item--danger' : ''}`}
              disabled={item.disabled}
              onClick={() => {
                setPlace(null);
                item.onSelect();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
