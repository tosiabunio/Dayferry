import { msg, locale } from './i18n.ts';
import type { CalendarDate, RecurrenceUnit, Rule } from '@dayferry/domain';
import { Plus, X } from 'lucide-react';
import { IconButton } from './IconButton.tsx';
import { ruleSummary } from './rules.ts';
import { useModal } from './modal.ts';

/**
 * The repeating to-dos, grouped by how often they repeat, each with what it does in words.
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
  const GROUPS: [RecurrenceUnit, string][] = [
    ['day', msg('Daily')],
    ['week', msg('Weekly')],
    ['month', msg('Monthly')],
    ['year', msg('Yearly')],
  ];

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
          {GROUPS.map(([unit, title]) => {
            const group = (rules ?? [])
              .filter((r) => r.unit === unit)
              .sort((a, b) => a.text.localeCompare(b.text, locale()));
            if (group.length === 0) return null;
            return (
              <section key={unit} className="rules__group" aria-labelledby={`rules-${unit}`}>
                <h3 id={`rules-${unit}`} className="rules__heading">
                  {title}
                </h3>
                <ul className="rules__list">
                  {group.map((rule) => (
                    <li key={rule.id}>
                      <button type="button" className="rules__item" onClick={() => onEdit(rule)}>
                        <span className="rules__text">{rule.text}</span>
                        <span className="rules__summary">{ruleSummary(rule, today)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
    </dialog>
  );
}
