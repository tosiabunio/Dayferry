import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Integrations, Feed, Agenda } from '@dayferry/domain';
import { msg, locale } from './i18n.ts';
import { request } from './api.ts';
import { useModal } from './modal.ts';
import { IconButton } from './IconButton.tsx';

const path = '/api/integrations';
function PrivateAddress({ value }: { value: string }) {
  const [status, setStatus] = useState('');
  return (
    <>
      <input
        aria-label={msg('Private address')}
        readOnly
        value={value}
        onFocus={(e) => e.target.select()}
      />
      <button
        type="button"
        className="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setStatus(msg('Copied'));
          } catch {
            setStatus(msg('Select and copy the address manually.'));
          }
        }}
      >
        {msg('Copy')}
      </button>
      <small role="status">{status}</small>
    </>
  );
}
function Filters({
  options,
  update,
}: {
  options: Feed | Agenda;
  update: (v: Partial<Pick<Feed, 'open' | 'completed' | 'recurring' | 'notes'>>) => void;
}) {
  const labels = {
    open: msg('Open tasks'),
    completed: msg('Completed tasks'),
    recurring: msg('Include recurring tasks'),
    notes: msg('Include notes'),
  };
  return (
    <>
      {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={options[k]}
            onChange={(e) => update({ [k]: e.target.checked })}
          />
          {labels[k]}
        </label>
      ))}
    </>
  );
}
export function IntegrationsDrawer({
  onClose,
  onCapture,
}: {
  onClose: () => void;
  onCapture: () => void;
}) {
  const ref = useModal();
  const [data, setData] = useState<Integrations>();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const fail = msg('Request failed. Check your connection and server settings.');
  useEffect(() => {
    let active = true;
    request<Integrations>('GET', path)
      .then((value) => {
        if (active) setData(value);
      })
      .catch(() => {
        if (active) setStatus(fail);
      });
    return () => {
      active = false;
    };
  }, [fail]);
  async function send(action: string, rotate = false) {
    if (!data || busy) return;
    if (
      (rotate || action.startsWith('disable')) &&
      !window.confirm(msg('This will invalidate the previous address. Continue?'))
    )
      return;
    setBusy(true);
    setStatus('');
    try {
      const body =
        action === 'feed'
          ? { action, rotate, value: data.feed }
          : action === 'agenda' || action === 'test'
            ? { action, value: data.agenda }
            : { action };
      const { settings, token } = await request<{ settings: Integrations; token: string | null }>(
        'POST',
        path,
        body,
      );
      if (token) setUrl(location.origin + '/api/calendar/' + token + '.ics');
      if (!settings.subscribed) setUrl('');
      setData({ ...settings, agenda: data.agenda, feed: data.feed });
      setStatus(action === 'test' ? msg('Test email sent') : msg('Settings saved'));
    } catch {
      setStatus(fail);
    } finally {
      setBusy(false);
    }
  }
  const a = data?.agenda,
    f = data?.feed;
  const agenda = (change: Partial<Agenda>) => {
    if (data) setData({ ...data, agenda: { ...data.agenda, ...change } });
    setStatus('');
  };
  const feed = (change: Partial<Feed>) => {
    if (data) setData({ ...data, feed: { ...data.feed, ...change } });
    setStatus('');
  };
  return (
    <dialog className="drawer" ref={ref} aria-labelledby="integrations-title" onCancel={onClose}>
      <div className="drawer__inner">
        <header className="drawer__header">
          <h2 className="drawer__title" id="integrations-title">
            {msg('Integrations')}
          </h2>
          <IconButton label={msg('Close')} onClick={onClose}>
            <X size={18} />
          </IconButton>
        </header>
        <div className="drawer__body integrations">
          <section className="integration-fields">
            <h3>{msg('Quick capture')}</h3>
            <small>{msg('Press Q on the board or bookmark /capture.')}</small>
            <button className="button" onClick={onCapture}>
              {msg('Add task')}
            </button>
          </section>
          {data && a && f && (
            <>
              <fieldset disabled={busy} className="integration-fields">
                <legend>{msg('Daily agenda')}</legend>
                {data.smtp ? (
                  <form
                    className="integration-fields"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void send('agenda');
                    }}
                  >
                    <label>
                      <input
                        type="checkbox"
                        checked={a.enabled}
                        onChange={(e) => agenda({ enabled: e.target.checked })}
                      />
                      {msg('Send my daily agenda')}
                    </label>
                    <label>
                      {msg('Delivery time')} · {data.timezone}
                      <input
                        type="time"
                        required
                        value={a.time}
                        onChange={(e) => agenda({ time: e.target.value })}
                      />
                    </label>
                    <label>
                      {msg('Language')}
                      <select
                        value={a.language}
                        onChange={(e) => agenda({ language: e.target.value as Agenda['language'] })}
                      >
                        <option value="en">English</option>
                        <option value="pl">Polski</option>
                      </select>
                    </label>
                    <div>{msg('Delivery days')}</div>
                    <div className="delivery-days">
                      {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                        <button
                          type="button"
                          key={d}
                          aria-pressed={a.weekdays.includes(d)}
                          onClick={() =>
                            agenda({
                              weekdays: a.weekdays.includes(d)
                                ? a.weekdays.filter((x) => x !== d)
                                : [...a.weekdays, d],
                            })
                          }
                        >
                          {new Date(2026, 1, 1 + d).toLocaleDateString(locale(), {
                            weekday: 'short',
                          })}
                        </button>
                      ))}
                    </div>
                    {!a.weekdays.length && <small>{msg('Choose at least one day.')}</small>}
                    <Filters options={a} update={agenda} />
                    <label>
                      <input
                        type="checkbox"
                        checked={a.empty}
                        onChange={(e) => agenda({ empty: e.target.checked })}
                      />
                      {msg('Send on empty days')}
                    </label>
                    <button className="button button--primary" disabled={!a.weekdays.length}>
                      {msg('Save')}
                    </button>
                    <button
                      type="button"
                      disabled={!a.weekdays.length || !a.time}
                      className="button"
                      onClick={() => void send('test')}
                    >
                      {msg('Send test email')}
                    </button>
                    {data.lastSent && (
                      <small>
                        {msg('Sent: {0}', new Date(data.lastSent).toLocaleString(locale()))}
                      </small>
                    )}
                    {data.lastError && (
                      <small>
                        {msg(
                          'Delivery failed: {0}',
                          new Date(data.lastError).toLocaleString(locale()),
                        )}
                      </small>
                    )}
                  </form>
                ) : (
                  <small>{msg('Requires SMTP on the server.')}</small>
                )}
              </fieldset>
              <fieldset disabled={busy} className="integration-fields">
                <legend>{msg('Email to task')}</legend>
                {data.incoming ? (
                  <>
                    <small>
                      {msg(
                        'Send a subject and notes from your account or reply to the agenda with one task per line.',
                      )}
                    </small>
                    {data.mailbox && <PrivateAddress key={data.mailbox} value={data.mailbox} />}
                    <button className="button" onClick={() => void send('mailbox', !!data.mailbox)}>
                      {data.mailbox ? msg('Replace address') : msg('Create address')}
                    </button>
                    {data.mailbox && (
                      <button className="button" onClick={() => void send('disableMailbox')}>
                        {msg('Disable')}
                      </button>
                    )}
                  </>
                ) : (
                  <small>{msg('Requires an incoming mail gateway.')}</small>
                )}
              </fieldset>
              <fieldset disabled={busy} className="integration-fields">
                <legend>{msg('Calendar subscription')}</legend>
                {data.calendar ? (
                  <form
                    className="integration-fields"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void send('feed');
                    }}
                  >
                    <small>
                      {msg(
                        'Anyone with this link can read the selected data. Copy it before closing.',
                      )}
                    </small>
                    <Filters options={f} update={feed} />
                    <label>
                      <input
                        type="checkbox"
                        checked={f.labels}
                        onChange={(e) => feed({ labels: e.target.checked })}
                      />
                      {msg('Day labels')}
                    </label>
                    {(['past', 'future'] as const).map((k) => (
                      <label key={k}>
                        {k === 'past' ? msg('Days before today') : msg('Days after today')}
                        <input
                          type="number"
                          min={0}
                          max={365}
                          required
                          value={Number.isNaN(f[k]) ? '' : f[k]}
                          onChange={(e) => feed({ [k]: e.target.valueAsNumber })}
                        />
                      </label>
                    ))}
                    <button className="button button--primary">
                      {data.subscribed ? msg('Save') : msg('Create calendar link')}
                    </button>
                    {url && <PrivateAddress key={url} value={url} />}
                    {data.subscribed && (
                      <>
                        <small>{msg('Subscription active')}</small>
                        <button
                          type="button"
                          className="button"
                          onClick={() => void send('feed', true)}
                        >
                          {msg('Replace calendar link')}
                        </button>
                        <button
                          type="button"
                          className="button"
                          onClick={() => void send('disableFeed')}
                        >
                          {msg('Disable')}
                        </button>
                      </>
                    )}
                  </form>
                ) : (
                  <small>{msg('Requires CALENDAR_FEED on the server.')}</small>
                )}
              </fieldset>
            </>
          )}
        </div>
        <div role="status" className="integration-status">
          {status}
        </div>
      </div>
    </dialog>
  );
}
