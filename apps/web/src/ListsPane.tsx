import { msg, pack } from './i18n.ts';
import type { List, Tab } from '@dayferry/domain';
import { ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { DragController } from './drag.ts';
import { IconButton } from './IconButton.tsx';
import { ListColumn } from './ListColumn.tsx';
import { NameField } from './NameField.tsx';
import { listsOf, todosIn, type BoardState, type BoardStore } from './store.ts';
import { TabBar } from './TabBar.tsx';

const PANEL_ID = 'lists-panel';
/** The lists pane stays between these heights; the days keep the rest of the screen. */
const MIN_HEIGHT = 120;
const DAYS_MIN_HEIGHT = 240;
const HEIGHT_STEP = 24;

/**
 * The undated lists, grouped in tabs. On a PC they sit in a pane under the days, which can be
 * collapsed to its tab bar and resized by its top edge; on a phone they are a screen of their
 * own, the lists one under another.
 */
export function ListsPane({
  variant,
  hidden = false,
  state,
  store,
  drag,
  columns,
  chosenTab,
  onSelectTab,
  confirm,
}: {
  variant: 'pane' | 'screen';
  /** On a phone, while the days are the screen shown. */
  hidden?: boolean;
  state: BoardState;
  store: BoardStore;
  drag: DragController;
  /** How many days are shown above, so the lists line up with them. */
  columns: number;
  /** The tab last chosen, kept by the board so that search can show a list's tab. */
  chosenTab: string | null;
  onSelectTab: (id: string) => void;
  confirm: (message: string, confirmLabel: string) => Promise<boolean>;
}) {
  const root = useRef<HTMLElement>(null);
  useEffect(() => (root.current ? drag.attach(root.current) : undefined), [drag]);

  const tabs = state.tabs ?? [];
  const active = tabs.find((t) => t.id === chosenTab)?.id ?? tabs[0]?.id ?? null;
  const lists = active ? listsOf(state.lists, active) : [];
  const collapsed = variant === 'pane' && (state.settings?.listsCollapsed ?? false);
  const [resizing, setResizing] = useState<number | null>(null);
  const height = resizing ?? state.settings?.listsHeight ?? 260;

  const deleteList = async (list: List) => {
    const count = todosIn(state.todos, { listId: list.id }).length;
    const sure =
      count === 0 ||
      (await confirm(
        msg('Delete the list “{0}” and {1} in it?', list.name, pack().tasks(count)),
        msg('Delete list'),
      ));
    if (sure) store.deleteList(list.id);
  };

  const deleteTab = async (tab: Tab) => {
    const inTab = listsOf(state.lists, tab.id);
    const count = inTab.reduce((n, l) => n + todosIn(state.todos, { listId: l.id }).length, 0);
    const sure =
      inTab.length === 0 ||
      (await confirm(
        msg(
          'Delete the tab “{0}” with {1} and {2}?',
          tab.name,
          pack().lists(inTab.length),
          pack().tasks(count),
        ),
        msg('Delete tab'),
      ));
    if (sure) store.deleteTab(tab.id);
  };

  /** Adds a list to the tab shown, making a first tab if there is none yet. */
  const addList = (name: string) => {
    let tabId = active;
    if (!tabId) {
      tabId = store.addTab(msg('Lists'));
      if (tabId) onSelectTab(tabId);
    }
    if (tabId) store.addList(tabId, name);
  };

  const style = { '--columns': columns, '--lists-height': `${height}px` } as CSSProperties;

  return (
    <section
      ref={root}
      className={`lists lists--${variant}${collapsed ? ' lists--collapsed' : ''}`}
      aria-label={msg('Lists')}
      hidden={hidden}
      style={style}
    >
      {variant === 'pane' && !collapsed && (
        <ResizeHandle
          height={height}
          onResize={setResizing}
          onDone={(h) => {
            setResizing(null);
            if (h !== state.settings?.listsHeight) store.updateSettings({ listsHeight: h });
          }}
        />
      )}
      <div className="lists__bar">
        <TabBar
          tabs={tabs}
          active={active}
          panelId={PANEL_ID}
          store={store}
          onSelect={onSelectTab}
          onDelete={(tab) => void deleteTab(tab)}
        />
        {variant === 'pane' && (
          <IconButton
            label={collapsed ? msg('Show the lists') : msg('Hide the lists')}
            aria-expanded={!collapsed}
            aria-controls={PANEL_ID}
            onClick={() => store.updateSettings({ listsCollapsed: !collapsed })}
          >
            {collapsed ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </IconButton>
        )}
      </div>
      {!collapsed && (
        <div
          className="lists__columns"
          id={PANEL_ID}
          role="tabpanel"
          aria-labelledby={active ? `tab-${active}` : undefined}
          aria-busy={state.tabs === null}
        >
          {lists.map((list, i) => (
            <ListColumn
              key={list.id}
              list={list}
              todos={todosIn(state.todos, { listId: list.id })}
              first={i === 0}
              last={i === lists.length - 1}
              store={store}
              drag={drag}
              onDelete={() => void deleteList(list)}
            />
          ))}
          {state.tabs !== null && <AddList onAdd={addList} empty={lists.length === 0} />}
        </div>
      )}
    </section>
  );
}

/** The column after the lists: a button that becomes a field for the new list's name. */
function AddList({ onAdd, empty }: { onAdd: (name: string) => void; empty: boolean }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="lists__add">
      {adding ? (
        <NameField
          initial=""
          label={msg('New list name')}
          placeholder={msg('List name')}
          className="list__name-field"
          onSave={(name) => {
            onAdd(name);
            setAdding(false);
          }}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <button type="button" className="lists__add-button" onClick={() => setAdding(true)}>
          <Plus size={16} aria-hidden="true" />
          {msg('Add a list')}
        </button>
      )}
      {empty && !adding && (
        <p className="lists__hint">{msg('Lists hold to-dos without a date, such as “Someday”.')}</p>
      )}
    </div>
  );
}

/**
 * The top edge of the lists pane, dragged to make it taller or shorter. The arrow keys do the
 * same once it has the focus.
 */
function ResizeHandle({
  height,
  onResize,
  onDone,
}: {
  height: number;
  onResize: (height: number) => void;
  onDone: (height: number) => void;
}) {
  const [start, setStart] = useState<{ y: number; height: number } | null>(null);
  const max = Math.max(MIN_HEIGHT, window.innerHeight - DAYS_MIN_HEIGHT);
  const clamp = (h: number) => Math.round(Math.min(max, Math.max(MIN_HEIGHT, h)));

  return (
    <div
      className="lists__resize"
      role="separator"
      aria-orientation="horizontal"
      aria-label={msg('Height of the lists')}
      aria-valuenow={height}
      aria-valuemin={MIN_HEIGHT}
      aria-valuemax={max}
      tabIndex={0}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        setStart({ y: e.clientY, height });
      }}
      onPointerMove={(e) => {
        if (start) onResize(clamp(start.height + start.y - e.clientY));
      }}
      onPointerUp={(e) => {
        if (!start) return;
        onDone(clamp(start.height + start.y - e.clientY));
        setStart(null);
      }}
      onPointerCancel={() => {
        if (start) onDone(start.height);
        setStart(null);
      }}
      onKeyDown={(e) => {
        const step = e.key === 'ArrowUp' ? HEIGHT_STEP : e.key === 'ArrowDown' ? -HEIGHT_STEP : 0;
        if (!step) return;
        e.preventDefault();
        onDone(clamp(height + step));
      }}
    />
  );
}
