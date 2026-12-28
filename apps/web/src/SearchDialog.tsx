import { msg } from './i18n.ts';
import {
  comparePositions,
  findMatch,
  prepareSearch,
  headingText,
  rowKind,
  SEARCH_LIMIT,
  SEARCH_QUERY_MAX,
  type CalendarDate,
  type List,
  type Tab,
  type Todo,
} from '@dayferry/domain';
import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, ApiError } from './api.ts';
import { placeLabel } from './days.ts';
import { Highlight } from './Markdown.tsx';
import { useModal } from './modal.ts';

/** Searches start once this many characters are typed, a moment after the last. */
const MIN_QUERY = 2;
const WAIT_MS = 150;

interface Found {
  query: string;
  todos: Todo[];
  more: boolean;
  failed?: boolean;
  /** Found on this device, without the server. */
  offline?: boolean;
}

/**
 * The to-dos this device has whose text or notes hold `query`, as the server would order them:
 * days first, latest first, then the lists in order. For when the server is out of reach.
 */
function searchHere(
  todos: ReadonlyMap<string, Todo>,
  lists: readonly List[],
  query: string,
): Pick<Found, 'todos' | 'more'> {
  const match = prepareSearch(query);
  const listOrder = new Map(lists.map((l, i) => [l.id, i]));
  const found = [...todos.values()]
    .filter((t) => match(t.text) >= 0 || match(t.notes) >= 0)
    .filter((t) => t.listId === null || listOrder.has(t.listId))
    .sort((a, b) => {
      if (a.day !== null && b.day !== null)
        return a.day === b.day ? comparePositions(a, b) : a.day < b.day ? 1 : -1;
      if (a.day !== null || b.day !== null) return a.day !== null ? -1 : 1;
      return listOrder.get(a.listId!)! - listOrder.get(b.listId!)! || comparePositions(a, b);
    });
  return { todos: found.slice(0, SEARCH_LIMIT), more: found.length > SEARCH_LIMIT };
}

/** Some notes around where they match, for a result whose text does not. */
function snippet(notes: string, query: string): string | null {
  const at = findMatch(notes, query);
  if (at < 0) return null;
  const start = Math.max(0, at - 30);
  const end = Math.min(notes.length, at + query.trim().length + 50);
  return `${start > 0 ? '…' : ''}${notes.slice(start, end).replace(/\s+/g, ' ')}${end < notes.length ? '…' : ''}`;
}

/**
 * Finds to-dos by their text or notes, wherever they are, from a field at the top of the
 * screen. Results are grouped by day, latest first, then by list; the arrow keys move between
 * them and Enter goes to one.
 */
export function SearchDialog({
  todos,
  tabs,
  lists,
  today,
  onChoose,
  onClose,
}: {
  /** The to-dos on this device, searched when the server is out of reach. */
  todos: ReadonlyMap<string, Todo>;
  tabs: readonly Tab[];
  lists: readonly List[];
  today: CalendarDate;
  onChoose: (todo: Todo) => void;
  onClose: () => void;
}) {
  const dialog = useModal();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const q = query.trim();
    if (q.length < MIN_QUERY) return;
    let stale = false;
    const timer = setTimeout(() => {
      api.search(q).then(
        (res) => {
          if (stale) return;
          setFound({ query: q, ...res });
          setActive(0);
        },
        (err: unknown) => {
          if (stale) return;
          if (err instanceof ApiError && err.unreachable)
            setFound({ query: q, ...searchHere(todos, lists, q), offline: true });
          else setFound({ query: q, todos: [], more: false, failed: true });
          setActive(0);
        },
      );
    }, WAIT_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query]);

  const short = query.trim().length < MIN_QUERY;
  const shown = short || found?.query !== query.trim() ? null : found;
  const results = shown?.todos ?? [];
  const waiting = !short && !shown;

  const groupOf = (todo: Todo) => placeLabel(todo, today, tabs, lists);

  const choose = (todo: Todo | undefined) => {
    if (todo) onChoose(todo);
  };

  let lastGroup = '';
  return (
    <dialog
      ref={dialog}
      className="dialog search"
      aria-label={msg('Search')}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="search__field">
        <Search size={18} aria-hidden="true" />
        <input
          className="search__input"
          type="search"
          value={query}
          maxLength={SEARCH_QUERY_MAX}
          placeholder={msg('Search to-dos and notes')}
          aria-label={msg('Search to-dos and notes')}
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls="search-results"
          aria-activedescendant={results.length > 0 ? `search-result-${active}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          enterKeyHint="search"
          data-autofocus
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              if (results.length === 0) return;
              const step = e.key === 'ArrowDown' ? 1 : -1;
              const next = (active + step + results.length) % results.length;
              setActive(next);
              document
                .getElementById(`search-result-${next}`)
                ?.scrollIntoView({ block: 'nearest' });
            } else if (e.key === 'Enter') {
              e.preventDefault();
              choose(results[active]);
            } else if (e.key === 'Escape') {
              // A search field would only empty itself on the first Escape.
              e.preventDefault();
              onClose();
            }
          }}
        />
      </div>
      <div className="search__results">
        {short ? (
          <p className="search__note">{msg('Type at least two letters.')}</p>
        ) : shown?.failed ? (
          <p className="search__note">{msg('Search did not work. Try again in a moment.')}</p>
        ) : shown?.offline && results.length === 0 && !waiting ? (
          <p className="search__note">
            {msg(
              'Nothing for “{0}” on this device. Offline, search sees only what it has.',
              shown.query,
            )}
          </p>
        ) : shown && results.length === 0 && !waiting ? (
          <p className="search__note">{msg('Nothing found for “{0}”.', shown.query)}</p>
        ) : null}
        {results.length > 0 && (
          <ul
            id="search-results"
            className="search__list"
            role="listbox"
            aria-label={msg('Results')}
          >
            {results.map((todo, i) => {
              const group = groupOf(todo);
              const header = group !== lastGroup;
              lastGroup = group;
              const text = rowKind(todo.text) === 'heading' ? headingText(todo.text) : todo.text;
              const inNotes = findMatch(text, shown!.query) < 0;
              const notes = inNotes ? snippet(todo.notes, shown!.query) : null;
              return (
                <li key={todo.id} role="presentation">
                  {header && (
                    <p className="search__group" aria-hidden="true">
                      {group}
                    </p>
                  )}
                  <div
                    id={`search-result-${i}`}
                    role="option"
                    aria-selected={i === active}
                    aria-label={`${text}, ${group}`}
                    className={`search__result${todo.done ? ' search__result--done' : ''}`}
                    onPointerMove={() => setActive(i)}
                    onClick={() => choose(todo)}
                  >
                    <span className="search__text">
                      <Highlight text={text} query={shown!.query} />
                    </span>
                    {notes && (
                      <span className="search__notes">
                        <Highlight text={notes} query={shown!.query} />
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {shown?.more && (
          <p className="search__note">
            {msg('Showing the first {0}. Add a word to narrow it.', results.length)}
          </p>
        )}
        {shown?.offline && results.length > 0 && (
          <p className="search__note">{msg('Offline: found among what this device has.')}</p>
        )}
      </div>
    </dialog>
  );
}
