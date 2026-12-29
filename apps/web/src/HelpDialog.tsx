import { msg } from './i18n.ts';
import { useModal } from './modal.ts';

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);
const MOD = MAC ? '⌘' : 'Ctrl';

/** The keyboard shortcuts, on a sheet that `?` opens. */
export function HelpDialog({ onClose }: { onClose: () => void }) {
  /** The shortcuts the board answers to, as the help sheet lists them. */
  const SHORTCUTS: { title: string; keys: [keys: string[], does: string][] }[] = [
    {
      title: msg('Anywhere'),
      keys: [
        [['←', '→'], msg('Previous or next day')],
        [['Shift ←', 'Shift →'], msg('Back or forward a screen of days')],
        [['Q'], msg('Quick capture')],
        [['F'], msg('Focus mode')],
        [['G'], msg('Go to date')],
        [['T'], msg('Back to today')],
        [['N'], msg('Add a to-do to today')],
        [['Alt Enter'], msg('Add at the top')],
        [['/', `${MOD} K`], msg('Search')],
        [[`${MOD} Z`], msg('Undo edit, completion, move or deletion')],
        [['L'], msg('Show or hide the lists')],
        [['R'], msg('Repeating to-dos')],
        [['?'], msg('These shortcuts')],
      ],
    },
    {
      title: msg('Format text'),
      keys: [
        [[MOD + ' B'], msg('Bold')],
        [[MOD + ' I'], msg('Italic')],
        [[MOD + ' K'], msg('Link')],
      ],
    },
    {
      title: msg('On a to-do'),
      keys: [
        [['Tab'], msg('Go to the next to-do')],
        [[MOD + ' D'], msg('Duplicate task')],
        [['Enter'], msg('Edit it')],
        [['Shift Enter'], msg('Open its details and notes')],
        [['Alt ↑', 'Alt ↓'], msg('Move it up or down')],
        [['Alt ←', 'Alt →'], msg('Move it to the day or list beside')],
        [['Esc'], msg('Stop editing, or close a panel')],
      ],
    },
  ];

  const dialog = useModal();
  return (
    <dialog
      ref={dialog}
      className="dialog help"
      aria-labelledby="help-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <h2 id="help-title" className="dialog__title">
        {msg('Keyboard shortcuts')}
      </h2>
      {SHORTCUTS.map((group) => (
        <section key={group.title} className="help__group">
          <h3 className="rules__heading">{group.title}</h3>
          <dl className="help__list">
            {group.keys.map(([keys, does]) => (
              <div key={does} className="help__row">
                <dt>
                  {keys.map((k, i) => (
                    <span key={k}>
                      {i > 0 && <span className="help__or"> {msg('or')} </span>}
                      <kbd>{k}</kbd>
                    </span>
                  ))}
                </dt>
                <dd>{does}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <div className="dialog__actions">
        <span className="dialog__spacer" />
        <button type="button" className="button" data-autofocus onClick={onClose}>
          {msg('Close')}
        </button>
      </div>
    </dialog>
  );
}
