import { msg } from './i18n.ts';
import type { Tab } from '@dayferry/domain';
import { Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { IconButton } from './IconButton.tsx';
import { MoreMenu } from './MoreMenu.tsx';
import { NameField } from './NameField.tsx';
import type { BoardStore } from './store.ts';

/**
 * The tabs above the lists. A tab is chosen by a click, or by the arrow keys once one has the
 * focus; a double click, or the menu, renames it.
 */
export function TabBar({
  tabs,
  active,
  panelId,
  store,
  onSelect,
  onDelete,
}: {
  tabs: readonly Tab[];
  active: string | null;
  /** The id of the panel the tabs control. */
  panelId: string;
  store: BoardStore;
  onSelect: (id: string) => void;
  onDelete: (tab: Tab) => void;
}) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const index = tabs.findIndex((t) => t.id === active);
  const current = tabs[index];

  const focusTab = (id: string) =>
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`#tab-${id}`)?.focus());

  return (
    <div className="tabs">
      <div
        ref={list}
        className="tabs__list"
        role="tablist"
        aria-label={msg('Tabs of lists')}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          if (!(e.target as Element).matches('[role="tab"]')) return;
          const next =
            tabs[(index + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
          if (!next) return;
          e.preventDefault();
          onSelect(next.id);
          focusTab(next.id);
        }}
      >
        {tabs.map((tab) =>
          renaming === tab.id ? (
            <NameField
              key={tab.id}
              initial={tab.name}
              label={msg('Tab name')}
              className="tabs__field"
              onSave={(name) => {
                store.renameTab(tab.id, name);
                setRenaming(null);
              }}
              onCancel={() => setRenaming(null)}
            />
          ) : (
            <button
              key={tab.id}
              id={`tab-${tab.id}`}
              type="button"
              role="tab"
              className="tabs__tab"
              aria-selected={tab.id === active}
              aria-controls={panelId}
              tabIndex={tab.id === active ? 0 : -1}
              onClick={() => onSelect(tab.id)}
              onDoubleClick={() => setRenaming(tab.id)}
            >
              {tab.name}
            </button>
          ),
        )}
      </div>
      {current && (
        <MoreMenu
          label={msg('More for the tab “{0}”', current.name)}
          items={[
            { label: msg('Rename tab'), onSelect: () => setRenaming(current.id) },
            {
              label: msg('Move tab left'),
              onSelect: () => store.moveTab(current.id, -1),
              disabled: index === 0,
            },
            {
              label: msg('Move tab right'),
              onSelect: () => store.moveTab(current.id, 1),
              disabled: index === tabs.length - 1,
            },
            { label: msg('Delete tab'), onSelect: () => onDelete(current), danger: true },
          ]}
        />
      )}
      {adding ? (
        <NameField
          initial=""
          label={msg('New tab name')}
          placeholder={msg('Tab name')}
          className="tabs__field"
          onSave={(name) => {
            const id = store.addTab(name);
            if (id) onSelect(id);
            setAdding(false);
          }}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <IconButton
          label={msg('Add a tab')}
          className="icon-button--small"
          onClick={() => setAdding(true)}
        >
          <Plus size={16} />
        </IconButton>
      )}
    </div>
  );
}
