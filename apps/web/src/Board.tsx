import { updateBadge, useDeviceOptions } from './DeviceOptions.ts';
import { DateStrip } from './DateStrip.tsx';
import { useDayInfo } from './useHolidays.ts';
import { FocusBar } from './FocusBar.tsx';

import { msg, pack, unitName } from './i18n.ts';
import {
  addDays,
  labelsOn,
  rowKind,
  todayIn,
  type CalendarDate,
  type ColumnCount,
  type CurrentUser,
  type Rule,
  type Todo,
} from '@dayferry/domain';
import {
  Focus,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Plug,
  PlusCircle,
  Bot,
  CloudOff,
  RefreshCw,
  Keyboard,
  Moon,
  Repeat,
  Search,
  Settings2,
  Sun,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import { api } from './api.ts';
import { forgetDevice, SESSION_KEY } from './device.ts';
import { AccountMenu, type AccountMenuItem } from './AccountMenu.tsx';
import { BottomNav, type Screen } from './BottomNav.tsx';
import { useConfirm } from './Confirm.tsx';
import { BoardContext } from './context.ts';
import { DateDialog } from './DateDialog.tsx';
import { Capture, capturePending, closeCapture } from './Capture.tsx';
import { IntegrationsDrawer } from './IntegrationsDrawer.tsx';
import { AgentsDrawer } from './AgentsDrawer.tsx';
import { SyncDrawer } from './SyncDrawer.tsx';
import { TrashDrawer } from './TrashDrawer.tsx';
import { DayLabels } from './DayLabels.tsx';
import { DayColumn } from './DayColumn.tsx';
import {
  effectiveColumns,
  loadWindow,
  PHONE_MAX_WIDTH,
  placeLabel,
  rangeLabel,
  truncate,
  visibleDays,
} from './days.ts';
import { DetailsPanel } from './DetailsPanel.tsx';
import { useBoardDrag, useBoardFocus, TYPING } from './useBoardInteractions.ts';
import { HelpDialog } from './HelpDialog.tsx';
import { IconButton } from './IconButton.tsx';
import { ListsPane } from './ListsPane.tsx';
import { RuleDialog } from './RuleDialog.tsx';
import { PreferencesDrawer } from './PreferencesDrawer.tsx';
import { RulesDrawer } from './RulesDrawer.tsx';
import { Segmented } from './Segmented.tsx';
import { SearchDialog } from './SearchDialog.tsx';
import { useLiveUpdates } from './live.ts';
import { applyLook } from './look.ts';
import { BoardStore, todosOnDay } from './store.ts';
import { Toasts } from './Toasts.tsx';
import { useViewportWidth } from './viewport.ts';

const COLUMN_CHOICES: ColumnCount[] = [1, 3, 5, 7];
/** The tab of lists last chosen on this device. */
const TAB_KEY = 'my2do.tab';
/** Today by the browser's own clock, until the server says what today is for the owner. */
const browserToday = () => todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone, new Date());

export function Board({
  user,
  onSignOut,
  onSessionEnded,
}: {
  user: CurrentUser;
  onSignOut: () => void;
  onSessionEnded: () => void;
}) {
  const [store] = useState(
    () =>
      new BoardStore({
        onSessionEnded: () => {
          updateBadge(0);
          onSessionEnded();
        },
        userId: user.id,
      }),
  );
  const state = useSyncExternalStore(store.subscribe, store.getState);
  const [signingOut, setSigningOut] = useState(false);
  const signOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      if (await store.hasUnsent()) {
        store.toast({
          kind: 'error',
          message: msg('Changes are waiting on this device. Sync all tabs before signing out.'),
        });
        return;
      }
      await api.signOut();
      updateBadge(0);
      store.forget();
      await forgetDevice();
      onSignOut();
    } catch {
      store.toast({
        kind: 'error',
        message: msg('Sign out failed. Check your connection and try again.'),
      });
    } finally {
      setSigningOut(false);
    }
  };
  useEffect(() => {
    const signedOut = (e: StorageEvent) => {
      if (e.key === SESSION_KEY && !e.newValue) {
        updateBadge(0);
        store.forget();
        onSignOut();
      }
    };
    window.addEventListener('storage', signedOut);
    return () => window.removeEventListener('storage', signedOut);
  }, [store, onSignOut]);
  const width = useViewportWidth();
  const phone = width < PHONE_MAX_WIDTH;
  const [options, changeOptions] = useDeviceOptions();
  const [shortcut] = useState(() =>
    location.pathname === '/' ? sessionStorage.getItem('dayferry-shortcut') : location.pathname,
  );
  const [todayOnly, setTodayOnly] = useState(shortcut === '/today');
  const [focus, setFocus] = useState(
    () =>
      shortcut === '/focus' ||
      (shortcut !== '/today' && sessionStorage.getItem('dayferry-focus') === '1'),
  );
  useEffect(() => {
    sessionStorage.removeItem('dayferry-shortcut');
    if (shortcut === '/today' || shortcut === '/focus') {
      history.replaceState(null, '', '/');
      sessionStorage.setItem('dayferry-focus', shortcut === '/focus' ? '1' : '0');
    }
  }, [shortcut]);
  const today = state.today ?? browserToday();
  const [linked, link] = useState(() => sessionStorage.getItem('dayferry-focus-task') ?? '');
  const focusTasks = useMemo(
    () => todosOnDay(state.todos, today).filter((t) => !t.done && rowKind(t.text) === 'todo'),
    [state.todos, today],
  );
  const badgeCount = options.badge && state.loadedDays.has(today) ? focusTasks.length : 0;
  useEffect(() => {
    updateBadge(badgeCount);
  }, [badgeCount]);

  const activeTask = focusTasks.some((t) => t.id === linked) ? linked : '';
  useEffect(() => {
    if (linked && state.todos.has(linked) && !activeTask) {
      link('');
      sessionStorage.removeItem('dayferry-focus-task');
    }
  }, [activeTask, linked, state.todos]);
  const [hide, setHide] = useState(() => sessionStorage.getItem('dayferry-focus-hide') === '1');
  const [tint, setTint] = useState(() => localStorage.getItem('dayferry-focus-tint') ?? 'plain');
  const toggleFocus = () => {
    sessionStorage.setItem('dayferry-focus', focus ? '0' : '1');
    setFocus(!focus);
  };
  const columns = focus || todayOnly ? 1 : effectiveColumns(state.settings?.columns ?? 5, width);

  // Where the board opens: today, or yesterday when chosen and today still shows beside it.
  const home = state.settings?.startOn === 'yesterday' && columns >= 3 ? addDays(today, -1) : today;
  // The first day shown. Null follows home, so it moves on when a new day starts.
  const [chosenStart, setChosenStart] = useState<CalendarDate | null>(null);
  const start = focus ? today : (chosenStart ?? home);
  const days = useMemo(() => visibleDays(start, columns), [start, columns]);
  const goTo = (day: CalendarDate) => setChosenStart(day === home ? null : day);
  // On a phone, the days and the lists are two screens.
  const [screen, setScreen] = useState<Screen>('days');
  const onLists = !focus && phone && screen === 'lists';
  const [confirmDialog, confirm] = useConfirm();
  // The repeating to-dos: the drawer that lists them, and the dialog that makes or changes one.
  const [rulesOpen, setRulesOpen] = useState(false);
  const [editing, setEditing] = useState<{ rule: Rule | null; task?: Todo } | null>(null);
  const rulesById = useMemo(
    () => new Map((state.rules ?? []).map((rule) => [rule.id, rule])),
    [state.rules],
  );
  // The tab of lists shown, here rather than in the pane so that search can go to a list.
  const [chosenTab, setChosenTab] = useState(() => localStorage.getItem(TAB_KEY));
  const selectTab = (id: string) => {
    setChosenTab(id);
    localStorage.setItem(TAB_KEY, id);
  };
  // The to-do whose details are open, and the search and shortcut dialogs.
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const details = detailsId ? state.todos.get(detailsId) : undefined;
  const [searchOpen, setSearchOpen] = useState(false);
  const [capture, setCapture] = useState(capturePending);
  const [integrations, setIntegrations] = useState(false);
  const [agentsOpen, setAgentsOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [labelDay, setLabelDay] = useState<string | null>(null);
  const [calendar, setCalendar] = useState<{ day: CalendarDate; moveId?: string } | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const showCompleted = focus ? !hide : (state.settings?.showCompleted ?? true);
  const context = useMemo(
    () => ({
      bulletStyle: state.settings?.bulletStyle ?? 'plain',
      gestures: phone && options.gestures,
      animation: options.animation,
      lastToday: focusTasks.length === 1 ? focusTasks[0]!.id : '',
      rules: rulesById,
      openDetails: setDetailsId,
      activeTask,
      focus,
      openRule: (rule: Rule, task: Todo) => setEditing({ rule, task }),
      showCompleted,
      offline: state.offline,
    }),
    [
      activeTask,
      phone,
      options,
      focusTasks,
      focus,
      rulesById,
      showCompleted,
      state.offline,
      state.settings?.bulletStyle,
    ],
  );

  // A to-do deleted while its details are open, here or elsewhere, closes them.
  useEffect(() => {
    if (detailsId && !details) setDetailsId(null);
  }, [detailsId, details]);

  const deleteRule = async (rule: Rule) => {
    const sure = await confirm(
      msg(
        'Delete the repeating to-do “{0}”? Its to-dos from today on go too, unless they were changed or done.',
        truncate(rule.text),
      ),
      msg('Delete'),
    );
    if (!sure) return;
    store.deleteRule(rule.id);
    setEditing(null);
  };

  // The board is kept on the device while open, and changes not yet sent wait there.
  useEffect(() => {
    void store.start();
    return () => store.stop();
  }, [store]);

  useEffect(() => {
    void store.loadSettings();
  }, [store]);

  useEffect(() => {
    void store.ensureLists();
    void store.ensureRules();
  }, [store]);

  useEffect(() => {
    const { from, to } = loadWindow(start, columns);
    void store.ensureDays(from, to);
  }, [store, start, columns]);

  useEffect(() => {
    store.watchBadge(options.badge ? state.today : null);
  }, [store, options.badge, state.today]);
  // The look follows the settings: theme, text size, spacing, ruled lines and accent.
  const loadedSettings = state.settings;
  useEffect(() => {
    if (loadedSettings) applyLook(loadedSettings);
  }, [loadedSettings]);

  useLiveUpdates(store);

  const { drag, columnsEl, onPointerDown, onPointerMove, onPointerUp, onPointerCancel } =
    useBoardDrag(store, start, focus ? () => {} : goTo, focus ? () => {} : setScreen);
  const settings = state.settings;
  const dayInfo = useDayInfo(settings);
  const calendarDays = days.map((day) => ({
    day,
    info: dayInfo(day),
  }));
  const listsCollapsed = settings?.listsCollapsed ?? false;

  const setFocusRequest = useBoardFocus();
  /** Shows a to-do where it is, as chosen in search: its day, or its list and tab. */
  const jumpTo = (todo: Todo) => {
    setSearchOpen(false);
    if (todo.done && !showCompleted) {
      if (todo.day) void store.loadForDetails(todo.day).then(() => setDetailsId(todo.id));
      else setDetailsId(todo.id);
      return;
    }
    if (todo.day !== null) {
      goTo(todo.day);
      setScreen('days');
    } else {
      const list = state.lists.find((l) => l.id === todo.listId);
      if (list) selectTab(list.tabId);
      setScreen('lists');
      if (!phone && listsCollapsed) store.updateSettings({ listsCollapsed: false });
    }
    setFocusRequest({ selector: `li[data-id="${todo.id}"]`, flash: true, at: Date.now() });
  };

  const chooseDate = (day: CalendarDate) => {
    setCalendar(null);
    if (calendar?.moveId) {
      const todo = store.getState().todos.get(calendar.moveId);
      if (!todo) return;
      // Use the top even for a day that has never been loaded on this device.
      store.move(todo.id, { day }, null);
      setDetailsId(null);
      setFocusRequest({ selector: `li[data-id="${todo.id}"]`, flash: true, at: Date.now() });
    }
    if (focus) return;
    goTo(day);
    setScreen('days');
  };

  const toggleLists = () => {
    if (phone) setScreen(onLists ? 'days' : 'lists');
    else store.updateSettings({ listsCollapsed: !listsCollapsed });
  };

  // Shortcuts that work anywhere on the board, except while typing or in a dialog. Keys a
  // focused control handles itself, such as the arrows in the tabs, are left to it.
  const onShortcut = useRef<(e: KeyboardEvent) => void>(() => {});
  useLayoutEffect(() => {
    onShortcut.current = (e) => {
      if (signingOut || e.defaultPrevented || e.isComposing || drag.dragging) return;
      if (document.querySelector('dialog[open]')) return;
      const typing = (e.target as Element).closest?.(TYPING);
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const run = (action: () => void) => {
        e.preventDefault();
        action();
      };
      if (
        !mod &&
        !e.altKey &&
        ((!typing && key === 'f') ||
          (focus &&
            key === 'Escape' &&
            (!typing || (e.target as Element).closest('.focus-header'))))
      )
        return run(toggleFocus);
      if (focus) {
        if (!typing && mod && key === 'z' && !e.shiftKey && store.undo()) e.preventDefault();
        if (!typing && !mod && !e.altKey && key === 'n')
          run(() =>
            setFocusRequest({ selector: 'main .todo__input', flash: false, at: Date.now() }),
          );
        return;
      }
      if (mod && !e.altKey && !e.shiftKey && key === 'k') return run(() => setSearchOpen(true));
      if (typing) return;
      if (mod && !e.altKey && !e.shiftKey && key === 'z') {
        // With nothing to restore, the browser keeps the key.
        if (store.undo(jumpTo)) e.preventDefault();
        return;
      }
      if (mod || e.altKey) return;
      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        const step = (key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? columns : 1);
        return run(() => {
          goTo(addDays(start, step));
          setScreen('days');
        });
      }
      if (e.key === '?') return run(() => setHelpOpen(true));
      if (e.key === '/') return run(() => setSearchOpen(true));
      if (e.shiftKey) return;
      if (key === 't')
        return run(() => {
          goTo(home);
          setScreen('days');
        });
      if (key === 'n')
        return run(() => {
          goTo(home);
          setScreen('days');
          setFocusRequest({
            selector: `section[data-day="${today}"] .todo__input`,
            flash: false,
            at: Date.now(),
          });
        });
      if (key === 'g') return run(() => setCalendar({ day: start }));
      if (key === 'l') return run(toggleLists);
      if (key === 'q') return run(() => setCapture(true));
      if (key === 'r') return run(() => setRulesOpen(true));
    };
  });
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => onShortcut.current(e);
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const themeLabel = settings?.theme === 'dark' ? msg('Light theme') : msg('Dark theme');
  const toggleTheme = () => {
    if (settings) store.updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' });
  };
  const themeIcon = settings?.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />;
  // The account menu holds the preferences and, on a phone, what the top bar has no room for.
  const menuItems: AccountMenuItem[] = [
    ...(phone
      ? [{ label: msg('Focus mode'), icon: <Focus size={16} />, onSelect: toggleFocus }]
      : []),
    {
      label: msg('Undo last change'),
      icon: <Undo2 size={16} aria-hidden="true" />,
      onSelect: () => {
        if (!store.undo(jumpTo)) store.toast({ kind: 'info', message: msg('Nothing to undo.') });
      },
    },
    {
      label: msg('Sync and import'),
      icon: <RefreshCw size={16} aria-hidden="true" />,
      onSelect: () => setSyncOpen(true),
    },
    {
      label: msg('Quick capture'),
      icon: <PlusCircle size={16} />,
      onSelect: () => setCapture(true),
    },
    { label: msg('Integrations'), icon: <Plug size={16} />, onSelect: () => setIntegrations(true) },
    {
      label: msg('AI agents'),
      icon: <Bot size={16} aria-hidden="true" />,
      onSelect: () => setAgentsOpen(true),
    },
    {
      label: msg('Trash'),
      icon: <Trash2 size={16} aria-hidden="true" />,
      onSelect: () => setTrashOpen(true),
    },
    ...(settings
      ? [
          {
            label: msg('Preferences'),
            icon: <Settings2 size={16} aria-hidden="true" />,
            onSelect: () => setPrefsOpen(true),
          },
        ]
      : []),
    ...(phone && settings
      ? [
          {
            label: themeLabel,
            icon:
              settings.theme === 'dark' ? (
                <Sun size={16} aria-hidden="true" />
              ) : (
                <Moon size={16} aria-hidden="true" />
              ),
            onSelect: toggleTheme,
          },
        ]
      : []),
    ...(phone
      ? []
      : [
          {
            label: msg('Keyboard shortcuts'),
            icon: <Keyboard size={16} aria-hidden="true" />,
            onSelect: () => setHelpOpen(true),
          },
        ]),
  ];

  return (
    <BoardContext value={context}>
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        data-focus={focus ? tint : undefined}
        inert={signingOut}
        className={`board${phone ? ' board--phone' : ''}`}
      >
        <FocusBar
          tasks={focusTasks}
          linked={activeTask}
          link={(value) => {
            link(value);
            sessionStorage.setItem('dayferry-focus-task', value);
          }}
          active={focus}
          exit={toggleFocus}
          hide={hide}
          setHide={(value) => {
            setHide(value);
            sessionStorage.setItem('dayferry-focus-hide', value ? '1' : '0');
          }}
          tint={tint}
          setTint={(value) => {
            setTint(value);
            localStorage.setItem('dayferry-focus-tint', value);
          }}
        />
        {!focus && (
          <header className="topbar">
            <span className="wordmark wordmark--small">Dayferry</span>
            {!phone && <p className="topbar__range">{rangeLabel(days[0]!, days.at(-1)!)}</p>}
            <div className="topbar__controls">
              <nav className="nav" aria-label={msg('Days')} hidden={onLists}>
                {!phone && columns > 1 && (
                  <IconButton
                    label={msg('Back {0} days', columns)}
                    onClick={() => goTo(addDays(start, -columns))}
                  >
                    <ChevronsLeft size={18} />
                  </IconButton>
                )}
                <IconButton label={msg('Previous day')} onClick={() => goTo(addDays(start, -1))}>
                  <ChevronLeft size={18} />
                </IconButton>
                <button
                  type="button"
                  className="nav__today"
                  disabled={start === home}
                  onClick={() => goTo(home)}
                >
                  {msg('Today')}
                </button>
                <IconButton label={msg('Next day')} onClick={() => goTo(addDays(start, 1))}>
                  <ChevronRight size={18} />
                </IconButton>
                {!phone && columns > 1 && (
                  <IconButton
                    label={msg('Forward {0} days', columns)}
                    onClick={() => goTo(addDays(start, columns))}
                  >
                    <ChevronsRight size={18} />
                  </IconButton>
                )}
              </nav>
              {!phone && settings && (
                <Segmented
                  label={msg('Days shown')}
                  value={todayOnly ? 1 : settings.columns}
                  options={COLUMN_CHOICES.map((n) => ({
                    value: n,
                    label: n + ' ' + unitName('day', n),
                    text: String(n),
                  }))}
                  onChange={(n) => {
                    setTodayOnly(false);
                    store.updateSettings({ columns: n });
                  }}
                />
              )}
              {(!phone || width >= 460) && (
                <IconButton label={msg('Focus mode')} onClick={toggleFocus} aria-keyshortcuts="F">
                  <Focus size={18} />
                </IconButton>
              )}
              <IconButton
                label={msg('Search')}
                aria-keyshortcuts="/ Control+K Meta+K"
                onClick={() => setSearchOpen(true)}
              >
                <Search size={18} />
              </IconButton>
              <IconButton
                label={msg('Repeating to-dos')}
                aria-keyshortcuts="R"
                onClick={() => setRulesOpen(true)}
              >
                <Repeat size={18} />
              </IconButton>
              {!phone && settings && (
                <IconButton label={themeLabel} onClick={toggleTheme}>
                  {themeIcon}
                </IconButton>
              )}
              <AccountMenu
                pending={state.unsent}
                user={user}
                items={menuItems}
                onSignOut={() => void signOut()}
              />
            </div>
          </header>
        )}

        {state.storageFailed && (
          <div role="alert" className="banner">
            {msg('Local save failed. Keep this tab open until changes sync.')}
          </div>
        )}
        {state.offline ? (
          <div className="banner banner--offline" role="status">
            <CloudOff size={14} aria-hidden="true" />
            {state.unsent && state.savingLocal
              ? msg('Offline. Saving changes on this device…')
              : state.unsent && state.storageFailed
                ? msg('Offline. Keep this tab open until changes sync.')
                : state.unsent > 0
                  ? pack().waiting(state.unsent)
                  : msg('Offline. Showing the board as this device last saw it.')}
            <button type="button" className="banner__action" onClick={() => store.retry()}>
              {msg('Try now')}
            </button>
          </div>
        ) : (
          state.loadFailed && (
            <div className="banner" role="alert">
              {msg('Dayferry could not be reached.')}{' '}
              <button type="button" className="banner__action" onClick={() => void store.reload()}>
                {msg('Try again')}
              </button>
            </div>
          )
        )}

        <main
          className="columns"
          data-labels={calendarDays.some((d) => d.info.summary)}
          ref={columnsEl}
          hidden={onLists}
          style={{ '--columns': columns } as CSSProperties}
        >
          {calendarDays.map(({ day, info }) => (
            <DayColumn
              key={day}
              info={info}
              onLabels={() => setLabelDay(day)}
              onDate={(day) => setCalendar({ day })}
              day={day}
              today={state.today}
              todos={todosOnDay(state.todos, day)}
              loaded={state.loadedDays.has(day)}
              store={store}
              drag={drag}
            />
          ))}
        </main>

        {!focus && (
          <ListsPane
            variant={phone ? 'screen' : 'pane'}
            hidden={phone && !onLists}
            state={state}
            store={store}
            drag={drag}
            chosenTab={chosenTab}
            onSelectTab={selectTab}
            confirm={confirm}
          />
        )}
        {!focus && phone && options.gestures && <DateStrip start={start} today={today} />}
        {!focus && phone && <BottomNav screen={screen} onChange={setScreen} />}
        {rulesOpen && (
          <RulesDrawer
            rules={state.rules}
            today={today}
            onNew={() => setEditing({ rule: null })}
            onEdit={(rule) => setEditing({ rule })}
            onClose={() => setRulesOpen(false)}
          />
        )}
        {editing && (
          <RuleDialog
            key={editing.rule?.id ?? 'new'}
            rule={editing.rule}
            task={editing.task}
            today={today}
            onSave={(input, scope) => {
              const { rule, task } = editing;
              if (!rule) store.addRule(input, task?.id);
              else if (scope === 'one' && task)
                store.update(task.id, {
                  text: input.text,
                  notes: input.notes ?? '',
                  highlight: input.highlight ?? null,
                });
              else
                store.updateRule(
                  rule.id,
                  input,
                  scope === 'future' && task?.occurrence
                    ? { from: task.occurrence }
                    : scope === 'all'
                      ? 'all'
                      : undefined,
                );
              setEditing(null);
            }}
            {...(editing.rule && { onDelete: () => void deleteRule(editing.rule!) })}
            onClose={() => setEditing(null)}
          />
        )}
        {details && (
          <DetailsPanel
            key={details.id}
            onRepeat={() => {
              const task = store.getState().todos.get(details.id);
              if (!task) return;
              const rule = task.ruleId ? rulesById.get(task.ruleId) : null;
              if (rule === undefined) return;
              setDetailsId(null);
              setEditing({ task, rule });
            }}
            today={today}
            tabs={state.tabs ?? []}
            lists={state.lists}
            onDestination={(place) => {
              store.move(details.id, place, null);
              setDetailsId(null);
              const moved = store.getState().todos.get(details.id);
              if (moved && !focus) jumpTo(moved);
            }}
            onMove={() => setCalendar({ day: details.day ?? today, moveId: details.id })}
            todo={details}
            where={placeLabel(details, state.today, state.tabs ?? [], state.lists)}
            rule={details.ruleId ? rulesById.get(details.ruleId) : undefined}
            store={store}
            onClose={() => {
              setDetailsId(null);
              setFocusRequest({
                selector: `li[data-id="${details.id}"]`,
                flash: false,
                at: Date.now(),
              });
            }}
          />
        )}
        {labelDay && settings && (
          <DayLabels
            day={labelDay}
            settings={settings}
            onChange={(id, value) => {
              store.changeLabel(id, value);
              if (value) {
                const target =
                  value.yearly && labelsOn(labelDay, { [id]: value }).length
                    ? labelDay
                    : value.date;
                if (!days.includes(target)) goTo(target);
              }
            }}
            onClose={() => setLabelDay(null)}
          />
        )}
        {calendar && (
          <DateDialog
            initial={calendar.day}
            settings={settings}
            onLabels={(day) => {
              setCalendar(null);
              setLabelDay(day);
            }}
            today={today}
            moving={!!calendar.moveId}
            original={details?.day ?? null}
            onChoose={chooseDate}
            onClose={() => setCalendar(null)}
          />
        )}
        {capture && settings && (
          <Capture
            today={state.today ?? todayIn(settings.timezone, new Date())}
            lists={state.lists}
            tabs={state.tabs ?? []}
            onSave={(place, text, notes) => {
              store.create(place, text, { notes });
              store.toast({ kind: 'info', message: msg('Task added') });
            }}
            onClose={() => {
              setCapture(false);
              closeCapture();
            }}
          />
        )}
        {integrations && (
          <IntegrationsDrawer
            onClose={() => setIntegrations(false)}
            onCapture={() => {
              setIntegrations(false);
              setCapture(true);
            }}
          />
        )}
        {agentsOpen && <AgentsDrawer onClose={() => setAgentsOpen(false)} />}
        {syncOpen && <SyncDrawer store={store} state={state} onClose={() => setSyncOpen(false)} />}
        {trashOpen && (
          <TrashDrawer
            state={state}
            store={store}
            onClose={() => setTrashOpen(false)}
            onRestore={(todo) => {
              setTrashOpen(false);
              store.restore(todo, true);
              jumpTo(todo);
            }}
          />
        )}
        {searchOpen && (
          <SearchDialog
            todos={state.todos}
            tabs={state.tabs ?? []}
            lists={state.lists}
            today={today}
            onChoose={jumpTo}
            onClose={() => setSearchOpen(false)}
          />
        )}
        {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
        {prefsOpen && settings && (
          <PreferencesDrawer
            options={options}
            changeOptions={changeOptions}
            settings={settings}
            phone={phone}
            onChange={(patch) => store.updateSettings(patch)}
            onClose={() => setPrefsOpen(false)}
          />
        )}
        {confirmDialog}
        <Toasts toasts={state.toasts} onDismiss={store.dismissToast} />
      </div>
    </BoardContext>
  );
}
