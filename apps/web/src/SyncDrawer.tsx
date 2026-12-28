import { msg, locale, pack } from './i18n.ts';
import { IMPORT_LIMIT, type ImportPreview } from '@dayferry/domain';
import { X } from 'lucide-react';
import { useState } from 'react';
import { api, ApiError } from './api.ts';
import { IconButton } from './IconButton.tsx';
import { useModal } from './modal.ts';
import type { BoardState, BoardStore } from './store.ts';

export function SyncDrawer({
  store,
  state,
  onClose,
}: {
  store: BoardStore;
  state: BoardState;
  onClose: () => void;
}) {
  const ref = useModal();
  const [preview, setPreview] = useState<{ data: unknown; summary: ImportPreview } | null>(null);
  const [preferences, setPreferences] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const locked = busy || state.syncing;
  const reset = () => {
    setPreview(null);
    setError('');
    setMessage('');
  };
  const sync = async () => {
    setMessage('');
    setError('');
    if (await store.syncNow()) setMessage(msg('Sync complete.'));
    else setError(msg('Sync incomplete. Check your connection and try again.'));
  };
  const run = async () => {
    if (!file || locked) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (preview) {
        await store.importFile(preview.data, preferences, preview.summary.confirmation);
        setPreview(null);
        setMessage(msg('Import complete.'));
      } else {
        if (file.size > IMPORT_LIMIT) throw new Error(msg('Choose a file up to 16 MiB.'));
        const data: unknown = JSON.parse(await file.text());
        const summary = await api.previewImport(data, preferences);
        setPreview({ data, summary });
      }
    } catch (err) {
      setPreview(null);
      setError(
        err instanceof SyntaxError
          ? msg('Invalid JSON file.')
          : err instanceof ApiError && err.unreachable
            ? preview
              ? msg('Could not confirm the import. Sync and preview again.')
              : msg('Cannot reach Dayferry. Try again online.')
            : err instanceof ApiError
              ? err.status === 409
                ? msg('Could not confirm the import. Sync and preview again.')
                : msg('Invalid backup. Check the file and preview again.')
              : err instanceof Error
                ? err.message
                : msg('Import failed.'),
      );
    } finally {
      setBusy(false);
    }
  };
  const summary = preview?.summary;
  return (
    <dialog
      ref={ref}
      className="drawer"
      aria-labelledby="sync-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div className="drawer__inner">
        <header className="drawer__header">
          <h2 className="drawer__title" id="sync-title">
            {msg('Sync and import')}
          </h2>
          <IconButton label={msg('Close')} disabled={busy} onClick={onClose}>
            <X size={18} />
          </IconButton>
        </header>
        <div className="drawer__body sync">
          <section>
            <h3>
              {state.offline
                ? msg('Offline')
                : state.syncing
                  ? msg('Syncing…')
                  : state.unsent
                    ? msg('Saving changes…')
                    : state.loadFailed
                      ? msg('Refresh needed')
                      : msg('Connected')}
            </h3>
            <p aria-live="polite">{pack().sync(state.unsent)}</p>
            <p>
              {msg('Last save on this device')} <br />
              {state.lastSavedAt ? (
                <time dateTime={state.lastSavedAt}>
                  {new Date(state.lastSavedAt).toLocaleString(locale())}
                </time>
              ) : (
                msg('No confirmed save yet')
              )}
            </p>
            <button className="button" disabled={locked} onClick={() => void sync()}>
              {msg('Sync now')}
            </button>
          </section>
          <section>
            <h3>{msg('Import a Dayferry backup')}</h3>
            <p>
              {msg(
                'Add missing records from a JSON export up to 16 MiB. Existing records stay unchanged. Deleted items stay deleted.',
              )}
            </p>
            <a className="date-action" href="/api/export" download>
              {msg('Download current backup')}
            </a>
            <a className="date-action" href="/api/export.csv" download>
              {msg('Download CSV')}
            </a>
            <input
              type="file"
              aria-label={msg('Dayferry JSON backup')}
              accept=".json,application/json"
              disabled={locked}
              onChange={(e) => {
                reset();
                setFile(e.target.files?.[0] ?? null);
              }}
            />
            <label>
              <input
                type="checkbox"
                checked={preferences}
                disabled={locked}
                onChange={(e) => {
                  reset();
                  setPreferences(e.target.checked);
                }}
              />{' '}
              {msg('Replace my preferences')}
            </label>
            {summary && (
              <div className="sync__preview" aria-live="polite">
                <strong>{msg('Import preview')}</strong>
                <p>
                  {msg('Exported')} {new Date(summary.exportedAt).toLocaleString(locale())}
                </p>
                <dl>
                  {Object.entries({
                    [msg('To-dos')]: summary.todos,
                    [msg('Lists')]: summary.lists,
                    [msg('Tabs')]: summary.tabs,
                    [msg('Repeating rules')]: summary.rules,
                    [msg('Day labels')]: summary.labels,
                    [msg('Included as deleted')]: summary.deleted,
                    [msg('Skipped or already present')]: summary.skipped,
                  }).map(([label, count]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{count}</dd>
                    </div>
                  ))}
                </dl>
                {summary.preferences && (
                  <p>{msg('This will replace all preferences, including your time zone.')}</p>
                )}
              </div>
            )}
            {state.unsent > 0 && <p>{msg('Sync pending changes before importing.')}</p>}
            <button
              className="button button--primary"
              disabled={
                !file ||
                locked ||
                state.offline ||
                state.unsent > 0 ||
                !!(
                  summary &&
                  !summary.preferences &&
                  !summary.todos &&
                  !summary.rules &&
                  !summary.labels &&
                  !summary.tabs &&
                  !summary.lists
                )
              }
              onClick={() => void run()}
            >
              {busy ? msg('Working…') : summary ? msg('Confirm import') : msg('Preview import')}
            </button>
          </section>
          {message && <p role="status">{message}</p>}
          {error && <p role="alert">{error}</p>}
        </div>
      </div>
    </dialog>
  );
}
