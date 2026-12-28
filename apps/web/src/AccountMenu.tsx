import { msg, pack } from './i18n.ts';
import type { CurrentUser } from '@dayferry/domain';
import { CircleUserRound, LogOut } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { appVersion } from './appVersion.ts';
import { IconButton } from './IconButton.tsx';

export interface AccountMenuItem {
  label: string;
  icon: ReactNode;
  onSelect: () => void;
}

/** Who is signed in, a few things there is no room for in the top bar, and signing out. */
export function AccountMenu({
  user,
  items = [],
  pending,
  onSignOut,
}: {
  user: CurrentUser;
  items?: AccountMenuItem[];
  pending: number;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className="menu" ref={root}>
      <IconButton
        label={msg('Account')}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <CircleUserRound size={18} />
      </IconButton>
      {pending > 0 && (
        <span className="sync-count" role="status" aria-label={pack().pending(pending)}>
          {pending}
        </span>
      )}
      {open && (
        <div className="menu__panel" role="menu">
          <p className="menu__heading">{msg('Signed in as')}</p>
          <p className="menu__email">{user.email}</p>
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className="menu__item"
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
          <button
            type="button"
            role="menuitem"
            className="menu__item"
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
          >
            <LogOut size={16} aria-hidden="true" />
            {msg('Sign out')}
          </button>
          <p className="menu__heading menu__version">
            Dayferry {appVersion(import.meta.env.VITE_BUILD_NUMBER)}
          </p>
        </div>
      )}
    </div>
  );
}
