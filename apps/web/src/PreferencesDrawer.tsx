import { badgeSupported, type DeviceOptions } from './DeviceOptions.ts';
import { LanguagePicker } from './LanguagePicker.tsx';
import { useHolidays } from './useHolidays.ts';
import { msg, locale, unitName } from './i18n.ts';
import type { ColumnCount, Settings, SettingsPatch, Size } from '@dayferry/domain';
import { Check, Download, X } from 'lucide-react';
import { useState, useEffect, useId, useRef, type ReactNode } from 'react';
import { IconButton } from './IconButton.tsx';
import { ACCENTS, accentColours, DEFAULT_ACCENT } from './look.ts';
import { useModal } from './modal.ts';
import { Segmented } from './Segmented.tsx';

const COLUMN_CHOICES: ColumnCount[] = [1, 3, 5, 7];

/** The timezones this browser knows, with the one in the settings even if it does not. */
function timezones(current: string): string[] {
  const known = Intl.supportedValuesOf('timeZone');
  return known.includes(current) ? known : [current, ...known];
}

/**
 * Every preference, in a drawer at the side (the whole screen on a phone). Each change is saved
 * and shown as it is made.
 */
export function PreferencesDrawer({
  options,
  changeOptions,
  settings,
  phone,
  onChange,
  onClose,
}: {
  options: DeviceOptions;
  changeOptions: (patch: Partial<DeviceOptions>) => void;
  settings: Settings;
  phone: boolean;
  onChange: (patch: SettingsPatch) => void;
  onClose: () => void;
}) {
  const holidays = useHolidays(true);
  const [remember, setRemember] = useState(
    () => localStorage.getItem('remember-checklists') === '1',
  );
  const SIZES: { value: Size; label: string }[] = [
    { value: 's', label: msg('Small') },
    { value: 'm', label: msg('Medium') },
    { value: 'l', label: msg('Large') },
  ];

  const SPACINGS: { value: Size; label: string }[] = [
    { value: 's', label: msg('Compact') },
    { value: 'm', label: msg('Normal') },
    { value: 'l', label: msg('Roomy') },
  ];

  const dialog = useModal();
  const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zoneId = useId();

  return (
    <dialog
      ref={dialog}
      className="drawer prefs"
      aria-labelledby="prefs-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer__inner">
        <header className="drawer__header">
          <h2 id="prefs-title" className="drawer__title">
            {msg('Preferences')}
          </h2>
          <IconButton label={msg('Close')} data-autofocus onClick={onClose}>
            <X size={18} />
          </IconButton>
        </header>
        <div className="drawer__body">
          <LanguagePicker />
          <Group title={msg('Look')}>
            <Row label={msg('Theme')}>
              <Segmented
                label={msg('Theme')}
                value={settings.theme}
                options={[
                  { value: 'light', label: msg('Light') },
                  { value: 'dark', label: msg('Dark') },
                ]}
                wide
                onChange={(theme) => onChange({ theme })}
              />
            </Row>
            <Row label={msg('Accent')} stacked>
              <Accents settings={settings} onChange={(accent) => onChange({ accent })} />
            </Row>
            <Row label={msg('Text size')}>
              <Segmented
                label={msg('Text size')}
                value={settings.textSize}
                options={SIZES}
                wide
                onChange={(textSize) => onChange({ textSize })}
              />
            </Row>
            <Row label={msg('Spacing')}>
              <Segmented
                label={msg('Spacing')}
                value={settings.spacing}
                options={SPACINGS}
                wide
                onChange={(spacing) => onChange({ spacing })}
              />
            </Row>
            <Switch
              label={msg('Ruled lines')}
              checked={settings.ruledLines}
              onChange={(ruledLines) => onChange({ ruledLines })}
            />
          </Group>

          <Group title={msg('List style')}>
            <Row label={msg('Lines starting with a hyphen and space')} stacked>
              <Segmented
                label={msg('Bullet style')}
                value={settings.bulletStyle ?? 'plain'}
                options={[
                  { value: 'plain', label: msg('Plain') },
                  { value: 'circle', label: msg('Circle') },
                  { value: 'square', label: msg('Square') },
                  { value: 'indent', label: msg('Indent') },
                ]}
                wide
                onChange={(bulletStyle) => onChange({ bulletStyle })}
              />
            </Row>
          </Group>
          <Group title={msg('Calendar')}>
            <Switch
              label={msg('Polish holidays')}
              checked={settings.polishHolidays ?? true}
              onChange={(polishHolidays) => onChange({ polishHolidays })}
            />
            <details className="integration-fields">
              <summary>{msg('Regional holidays')}</summary>
              {holidays?.countries.map((country) => {
                const selected = settings.calendars ?? [];
                const current = selected.find((c) => c.split('.')[0] === country);
                return (
                  <label key={country}>
                    {new Intl.DisplayNames([locale()], { type: 'region' }).of(country)}
                    <select
                      value={current ?? ''}
                      onChange={(e) =>
                        onChange({
                          calendars: [
                            ...selected.filter((c) => c !== current),
                            e.target.value,
                          ].filter(Boolean),
                        })
                      }
                    >
                      <option value="">{msg('Off')}</option>
                      <option value={country}>{msg('National holidays')}</option>
                      {Object.entries(holidays.regions[country]!).map(([id, name]) => (
                        <option key={id} value={country + '.' + id}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                );
              })}
            </details>
            <small>
              {msg(
                'Open a date and choose Day labels to add birthdays, anniversaries or custom labels.',
              )}
            </small>
            <Switch
              label={msg('Swipe tasks on mobile')}
              checked={settings.swipeTasks ?? false}
              onChange={(swipeTasks) => onChange({ swipeTasks })}
            />
            <small>
              {msg(
                'Swipe a task right for tomorrow or left for Trash. Swipe empty space to change days.',
              )}
            </small>
          </Group>
          <Group title={msg('Board')}>
            {!phone && (
              <Row label={msg('Days shown')}>
                <Segmented
                  label={msg('Days shown')}
                  value={settings.columns}
                  options={COLUMN_CHOICES.map((n) => ({
                    value: n,
                    label: n + ' ' + unitName('day', n),
                    text: String(n),
                  }))}
                  onChange={(columns) => onChange({ columns })}
                />
              </Row>
            )}
            <Row
              label={msg('First day')}
              hint={msg('Yesterday shows only with three days or more.')}
            >
              <Segmented
                label={msg('First day')}
                value={settings.startOn}
                options={[
                  { value: 'today', label: msg('Today') },
                  { value: 'yesterday', label: msg('Yesterday') },
                ]}
                wide
                onChange={(startOn) => onChange({ startOn })}
              />
            </Row>
            <Switch
              label={msg('Show done to-dos')}
              checked={settings.showCompleted}
              onChange={(showCompleted) => onChange({ showCompleted })}
            />
          </Group>

          <Group title={msg('On this device')}>
            {phone && (
              <Switch
                label={msg('Pull to add and drag onto dates')}
                checked={options.gestures}
                onChange={(gestures) => changeOptions({ gestures })}
              />
            )}
            {badgeSupported() && (
              <Switch
                label={msg('Show open tasks for today on the app icon')}
                checked={options.badge}
                onChange={(badge) => changeOptions({ badge })}
              />
            )}
            <Row label={msg('Completion animation')} stacked>
              <Segmented
                wide
                label={msg('Completion animation')}
                value={options.animation}
                options={[
                  { value: 'off', label: msg('Off') },
                  { value: 'check', label: msg('Checkmark') },
                  { value: 'boat', label: msg('Paper boat') },
                ]}
                onChange={(animation) => changeOptions({ animation })}
              />
            </Row>
          </Group>
          <Group title={msg('Checklist')}>
            <Switch
              label={msg('Remember expanded checklists on this device')}
              checked={remember}
              onChange={(v) => {
                setRemember(v);
                localStorage.setItem('remember-checklists', v ? '1' : '0');
                if (!v)
                  for (const k of Object.keys(localStorage))
                    if (k.startsWith('dayferry-expanded-')) localStorage.removeItem(k);
              }}
            />
          </Group>
          <Group title={msg('Time')}>
            <div className="prefs__row prefs__row--stacked">
              <label className="prefs__label" htmlFor={zoneId}>
                {msg('Timezone')}
              </label>
              <select
                id={zoneId}
                className="input"
                value={settings.timezone}
                aria-describedby={`${zoneId}-hint`}
                onChange={(e) => onChange({ timezone: e.target.value })}
              >
                {timezones(settings.timezone).map((zone) => (
                  <option key={zone} value={zone}>
                    {zone.replaceAll('_', ' ')}
                  </option>
                ))}
              </select>
              <p id={`${zoneId}-hint`} className="prefs__hint">
                {msg('A new day starts at midnight here, and unfinished to-dos move to it.')}
              </p>
              {deviceZone !== settings.timezone && (
                <button
                  type="button"
                  className="prefs__link"
                  onClick={() => onChange({ timezone: deviceZone })}
                >
                  {msg('Use this device’s timezone,')} {deviceZone.replaceAll('_', ' ')}
                </button>
              )}
            </div>
          </Group>

          <Group title={msg('Your data')}>
            <p className="prefs__hint">
              {msg(
                'Everything in one file: to-dos, notes, lists, repeating to-dos and these preferences.',
              )}
            </p>
            <a className="button prefs__download" href="/api/export" download>
              <Download size={16} aria-hidden="true" />
              {msg('Download a copy')}
            </a>
          </Group>
        </div>
      </div>
    </dialog>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="prefs__group" aria-labelledby={id}>
      <h3 id={id} className="rules__heading">
        {title}
      </h3>
      {children}
    </section>
  );
}

function Row({
  label,
  hint,
  stacked = false,
  children,
}: {
  label: string;
  hint?: string;
  /** The control goes under its label rather than beside it. */
  stacked?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`prefs__row${stacked ? ' prefs__row--stacked' : ''}`}>
      <span className="prefs__label" aria-hidden="true">
        {label}
      </span>
      {children}
      {hint && <p className="prefs__hint prefs__hint--full">{hint}</p>}
    </div>
  );
}

function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="prefs__row prefs__switch">
      <span className="prefs__label">{label}</span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

/**
 * The accents to choose from, each shown as it will look in the theme in use, and a colour
 * picker for any other.
 */
function Accents({
  settings,
  onChange,
}: {
  settings: Settings;
  onChange: (accent: string) => void;
}) {
  // The picker reports every colour it passes through; only where it stops is saved.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const own = settings.accent !== '' && !ACCENTS.some((a) => a.value === settings.accent);
  const colours = (value: string) => accentColours(value || DEFAULT_ACCENT, settings.theme);
  const choices = [...ACCENTS.map((a) => a.value), ...(own ? [settings.accent] : [])];
  const buttons = useRef(new Map<string, HTMLButtonElement>());

  return (
    <div className="prefs__accents">
      <div
        className="swatches"
        role="radiogroup"
        aria-label={msg('Accent')}
        onKeyDown={(e) => {
          const step =
            e.key === 'ArrowRight' || e.key === 'ArrowDown'
              ? 1
              : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
                ? -1
                : 0;
          if (!step) return;
          e.preventDefault();
          const index = choices.indexOf(settings.accent);
          const next = choices[(index + step + choices.length) % choices.length]!;
          onChange(next);
          buttons.current.get(next)?.focus();
        }}
      >
        {[...ACCENTS, ...(own ? [{ name: msg('Your colour'), value: settings.accent }] : [])].map(
          (accent) => {
            const checked = settings.accent === accent.value;
            return (
              <button
                key={accent.value || 'default'}
                ref={(el) => {
                  if (el) buttons.current.set(accent.value, el);
                  else buttons.current.delete(accent.value);
                }}
                type="button"
                role="radio"
                aria-checked={checked}
                aria-label={
                  accent.value === '' ? msg('{0}, the default', accent.name) : accent.name
                }
                title={accent.name}
                tabIndex={checked ? 0 : -1}
                className="swatch"
                style={{
                  background: colours(accent.value).accent,
                  color: colours(accent.value).accentText,
                }}
                onClick={() => onChange(accent.value)}
              >
                {checked && <Check size={14} strokeWidth={3} aria-hidden="true" />}
              </button>
            );
          },
        )}
      </div>
      <label className="prefs__link prefs__pick">
        {msg('Pick another colour')}{' '}
        <input
          type="color"
          className="prefs__picker"
          value={settings.accent || DEFAULT_ACCENT}
          onChange={(e) => {
            const value = e.target.value.toLowerCase();
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => onChange(value), 300);
          }}
        />
      </label>
    </div>
  );
}
