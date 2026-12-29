import { msg } from './i18n.ts';
import type { CalendarDate, Rule } from '@dayferry/domain';
import { Plus, X } from 'lucide-react';
import { IconButton } from './IconButton.tsx';
import { useState } from 'react';
import { shortDate } from './days.ts';
import { browseRules, ruleSummary } from './rules.ts';
import { useModal } from './modal.ts';

/**
 * The repeating to-dos, sorted by how often they repeat, each with what it does in words.
 * Choosing one opens it to change; a button at the top makes a new one.
 */
export function RulesDrawer({
  rules,
  today,
  onNew,
  onEdit,
  onClose,
}: {
  rules: readonly Rule[] | null;
  today: CalendarDate;
  onNew: () => void;
  onEdit: (rule: Rule) => void;
  onClose: () => void;
}) {
  const [query, search] = useState('');
  const [status, filter] = useState('all');
  const [sort, order] = useState('frequency');
  const results = browseRules(rules ?? [], today, query, status, sort);
  const dialog = useModal();
  return (
    <dialog
      ref={dialog}
      className="drawer"
      aria-labelledby="rules-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // A click on the shade beside the drawer closes it.
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer__inner">
        <header className="drawer__header">
          <h2 id="rules-title" className="drawer__title">
            {msg('Repeating to-dos')}
          </h2>
          <IconButton label={msg('Close')} onClick={onClose}>
            <X size={18} />
          </IconButton>
        </header>
        <div className="drawer__body" aria-busy={rules === null}>
          <button type="button" className="rules__new" data-autofocus onClick={onNew}>
            <Plus size={16} aria-hidden="true" />
            {msg('New repeating to-do')}
          </button>
          <p className="rules__empty">
            {msg(
              'On any day, try “Read every weekday” or “Spacer w weekendy”. Start with a backslash (\\) to keep the wording.',
            )}
          </p>
          {rules?.length === 0 && (
            <p className="rules__empty">
              {msg(
                'Nothing repeats yet. A repeating to-do shows up on each of its days, where each one can be done, moved, or changed on its own.',
              )}
            </p>
          )}
          <div className="series-tools">
            <input
              type="search"
              aria-label={msg('Search series')}
              placeholder={msg('Search series')}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label={msg('Series status')}
              value={status}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="all">{msg('All series')}</option>
              <option value="active">{msg('Active')}</option>
              <option value="ended">{msg('Ended')}</option>
            </select>
            <select
              aria-label={msg('Sort series by')}
              value={sort}
              onChange={(e) => order(e.target.value)}
            >
              <option value="frequency">{msg('Frequency')}</option>
              <option value="title">{msg('Title')}</option>
              <option value="next">{msg('Next occurrence')}</option>
            </select>
          </div>
          {rules?.length && !results.length ? (
            <p role="status">{msg('No matching series')}</p>
          ) : null}
          <ul className="rules__list">
            {results.map(({ rule, next }) => (
              <li key={rule.id}>
                <button type="button" className="rules__item" onClick={() => onEdit(rule)}>
                  <span className="rules__text">{rule.text}</span>
                  <span className="rules__summary">
                    {ruleSummary(rule, today)} ·{' '}
                    {next ? msg('Next scheduled date {0}', shortDate(next)) : msg('Ended')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </dialog>
  );
}
