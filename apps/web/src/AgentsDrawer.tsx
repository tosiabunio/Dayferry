import { msg, locale, pack, unitName } from './i18n.ts';
import type { AgentOverview, AgentScope } from '@dayferry/domain';
import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from './api.ts';
import { useConfirm } from './Confirm.tsx';
import { IconButton } from './IconButton.tsx';
import { useModal } from './modal.ts';

export function AgentsDrawer({ onClose }: { onClose: () => void }) {
  const ref = useModal();
  const [dialog, confirm] = useConfirm();
  const [overview, setOverview] = useState<AgentOverview | null>(null);
  const [name, setName] = useState('');
  const [scope, setScope] = useState<AgentScope>('read');
  const [days, setDays] = useState(30);
  const [secret, setSecret] = useState<{ id: string; token: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [copied, setCopied] = useState(false);
  const generation = useRef(0);

  async function refresh() {
    const current = ++generation.current;
    setBusy(true);
    setError('');
    try {
      const data = await api.agents();
      if (current === generation.current) setOverview(data);
    } catch {
      if (current === generation.current)
        setError(msg('Could not load agent access. Check your connection and refresh.'));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }
  useEffect(() => {
    void refresh();
    return () => {
      generation.current++;
    };
  }, []);

  async function create() {
    if (busy || !name.trim()) return;
    setBusy(true);
    setError('');
    try {
      const created = await api.createAgent(name.trim(), scope, days);
      setSecret(created);
      setCopied(false);
      setName('');
      setScope('read');
      setDays(30);
      await refresh();
    } catch {
      setError(
        msg('Could not confirm creation. Refresh and revoke any token you did not receive.'),
      );
      setBusy(false);
    }
  }
  async function revoke(id: string, label: string) {
    if (
      !(await confirm(
        msg('Revoke access for “{0}”? This token will stop working immediately.', label),
        msg('Revoke'),
      ))
    )
      return;
    setBusy(true);
    setError('');
    try {
      await api.revokeAgent(id);
      if (secret?.id === id) setSecret(null);
      await refresh();
    } catch {
      setError(msg('Could not confirm revocation. Refresh to check access.'));
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={ref}
      className="drawer"
      aria-labelledby="agents-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="drawer__inner">
        <header className="drawer__header">
          <h2 className="drawer__title" id="agents-title">
            {msg('AI agents')}
          </h2>
          <IconButton label={msg('Close')} onClick={onClose}>
            <X size={18} />
          </IconButton>
        </header>
        <div className="drawer__body sync agents">
          <section>
            <h3>{msg('Connect via MCP')}</h3>
            {secret ? (
              <>
                <p>
                  {msg(
                    'Save this token now. It will only appear once. Set DAYFERRY_TOKEN in your MCP client and run',
                  )}{' '}
                  <code>node scripts/mcp.ts</code> {msg('from the project.')}
                </p>
                <input
                  aria-label={msg('New agent token')}
                  readOnly
                  autoComplete="off"
                  value={secret.token}
                  onFocus={(e) => e.target.select()}
                />
                <div className="agents__actions">
                  <button
                    className="button button--primary"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(secret.token);
                        setCopied(true);
                      } catch {
                        setError(msg('Select the token and copy it manually.'));
                      }
                    }}
                  >
                    {copied ? msg('Copied') : msg('Copy token')}
                  </button>
                  <button className="button" onClick={() => setSecret(null)}>
                    {msg('Done')}
                  </button>
                </div>
              </>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void create();
                }}
              >
                <label>
                  {msg('Agent name')}{' '}
                  <input
                    required
                    maxLength={60}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={msg('Personal assistant')}
                  />
                </label>
                <label>
                  {msg('Access')}{' '}
                  <select
                    value={scope}
                    onChange={(e) => setScope(e.target.value === 'write' ? 'write' : 'read')}
                  >
                    <option value="read">{msg('Read only')}</option>
                    <option value="write">{msg('Read and write')}</option>
                  </select>
                </label>
                <p>
                  {scope === 'read'
                    ? msg('Can read all tasks, notes, lists, repeating rules and trash.')
                    : msg(
                        'Can also create, edit, move and delete tasks, change lists and manage repeating rules.',
                      )}
                </p>
                <label>
                  {msg('Expires in')}{' '}
                  <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
                    {[7, 30, 90, 365].map((d) => (
                      <option key={d} value={d}>
                        {d} {unitName('day', d)}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="button button--primary"
                  disabled={busy || !overview || !name.trim()}
                >
                  {msg('Create token')}
                </button>
              </form>
            )}
          </section>
          {error && <p role="alert">{error}</p>}
          <section>
            <div className="agents__actions">
              <h3>{msg('Access tokens')}</h3>
              <button className="date-action" disabled={busy} onClick={() => void refresh()}>
                {msg('Refresh')}
              </button>
            </div>
            {overview?.tokens.length === 0 && <p>{msg('No tokens yet.')}</p>}
            {overview?.tokens.map((t) => {
              const active = !t.revokedAt && t.expiresAt > overview.now;
              return (
                <div key={t.id} className="agents__row">
                  <strong>{t.name}</strong> <small>#{t.id.slice(0, 8)}</small> ·{' '}
                  {t.scope === 'write' ? msg('Read and write') : msg('Read only')}
                  <p>
                    {t.revokedAt ? msg('Revoked') : active ? msg('Expires') : msg('Expired')}{' '}
                    {new Date(t.revokedAt ?? t.expiresAt).toLocaleString(locale())}
                  </p>
                  {active && (
                    <button
                      className="date-action"
                      disabled={busy}
                      onClick={() => void revoke(t.id, t.name)}
                    >
                      {msg('Revoke')}
                    </button>
                  )}
                </div>
              );
            })}
          </section>
          <section>
            <h3>{msg('Recent activity')}</h3>
            <p>{msg('Last 100 requests, including denied operations.')}</p>
            {overview?.history.length === 0 && <p>{msg('No activity yet.')}</p>}
            {overview?.history.map((row) => (
              <div key={row.id} className="agents__row">
                <strong>{row.name}</strong> <small>#{row.tokenId.slice(0, 8)}</small> ·{' '}
                {pack().operation(row.operation)}
                <p>
                  {new Date(row.at).toLocaleString(locale())} ·{' '}
                  {row.status < 400 ? 'OK' : msg('Failed')} ({row.status})
                </p>
                {row.target && <small>{row.target}</small>}
              </div>
            ))}
          </section>
        </div>
      </div>
      {dialog}
    </dialog>
  );
}
