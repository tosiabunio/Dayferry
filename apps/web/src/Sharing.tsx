import { useEffect, useState } from 'react';
import { msg } from './i18n.ts';
import { request } from './api.ts';
import { useModal } from './modal.ts';
import { InlineMarkdown } from './Markdown.tsx';
type PublicList = { name: string; message: string; items: { text: string; done: boolean }[] };
type Status = { enabled: boolean; share: { message: string; expiresAt: string | null } | null };

export function PublicView() {
  const [token, setToken] = useState(location.hash.slice(1));
  useEffect(() => {
    function changed() {
      setList(undefined);
      setToken(location.hash.slice(1));
    }
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
  }, []);
  const [list, setList] = useState<PublicList | null>();
  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/shared', {
      method: 'POST',
      credentials: 'omit',
      cache: 'no-store',
      signal: controller.signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const v = (await r.json()) as PublicList;
        if (!controller.signal.aborted) setList(v);
      })
      .catch(() => {
        if (!controller.signal.aborted) setList(null);
      });
    return () => controller.abort();
  }, [token]);
  return (
    <main className="public-list">
      <small>Dayferry · {msg('Read only')}</small>
      {list ? (
        <>
          <h1>{list.name}</h1>
          <p>{list.message}</p>
          <ul>
            {list.items.map((t, i) => (
              <li key={i}>
                <input type="checkbox" checked={t.done} disabled aria-label={t.text} />
                <span>
                  <InlineMarkdown text={t.text} />
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : list === null ? (
        <p role="alert">{msg('This list is unavailable.')}</p>
      ) : (
        '…'
      )}
    </main>
  );
}

export function ShareDialog({ id, name, close }: { id: string; name: string; close: () => void }) {
  const ref = useModal();
  const url = '/api/lists/' + id + '/share';
  const [status, setStatus] = useState<Status>();
  const [message, setMessage] = useState('');
  const [days, setDays] = useState('7');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    void request<Status>('GET', url)
      .then((s) => {
        setStatus(s);
        setMessage(s.share?.message ?? '');
      })
      .catch(() => setError(true));
  }, [url]);
  async function change(revoke: boolean) {
    setBusy(true);
    setError(false);
    setCopied(false);
    try {
      if (revoke) {
        await request('DELETE', url);
        setLink('');
        setStatus({ enabled: !!status?.enabled, share: null });
      } else {
        const r = await request<{ token: string; expiresAt: string | null }>('POST', url, {
          message,
          days: Number(days) || null,
        });
        setStatus({ enabled: true, share: { message, expiresAt: r.expiresAt } });
        setLink(location.origin + '/share#' + r.token);
      }
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      className="dialog share-dialog"
      ref={ref}
      aria-label={msg('Share list')}
      onCancel={close}
    >
      <h2>
        {msg('Share list')} · {name}
      </h2>
      {status?.enabled === false && <p>{msg('Sharing is disabled on this server.')}</p>}
      {status?.enabled && (
        <>
          <p>
            {msg(
              'Anyone with the link can read current and future task titles and completion status. Notes and images stay private.',
            )}
          </p>
          {!status.share && (
            <>
              <label>
                {msg('Message')}
                <textarea
                  className="input"
                  maxLength={500}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
              </label>
              <label>
                {msg('Link expires')}{' '}
                <select className="input" value={days} onChange={(e) => setDays(e.target.value)}>
                  <option value="1">{msg('One day')}</option>
                  <option value="7">{msg('One week')}</option>
                  <option value="30">{msg('30 days')}</option>
                  <option value="0">{msg('Never')}</option>
                </select>
              </label>
              <button
                className="button button--primary"
                disabled={busy}
                onClick={() => void change(false)}
              >
                {msg('Create link')}
              </button>
            </>
          )}
        </>
      )}
      {status?.share && (
        <>
          <p>{status.share.message}</p>
          <p>
            {msg('Link expires')} ·{' '}
            {status.share.expiresAt
              ? new Date(status.share.expiresAt).toLocaleString()
              : msg('Never')}
          </p>
          {link ? (
            <>
              <input
                className="input"
                aria-label={msg('Shared link')}
                readOnly
                value={link}
                onFocus={(e) => e.target.select()}
              />
              <button
                className="button"
                onClick={() =>
                  void navigator.clipboard
                    .writeText(link)
                    .then(() => setCopied(true))
                    .catch(() => setError(true))
                }
              >
                {copied ? msg('Copied') : msg('Copy link')}
              </button>
            </>
          ) : (
            <p>{msg('Revoke the current link to create another one.')}</p>
          )}
          <button className="button" disabled={busy} onClick={() => void change(true)}>
            {msg('Revoke link')}
          </button>
        </>
      )}
      {error && <p role="alert">{msg('Could not access the link. Check your connection.')}</p>}
      <button className="button" onClick={close}>
        {msg('Close')}
      </button>
    </dialog>
  );
}
