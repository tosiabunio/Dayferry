import { useRef, useState, type ReactNode } from 'react';
import { ImagePlus, X } from 'lucide-react';
import type { Todo } from '@dayferry/domain';
import { msg } from './i18n.ts';
import { IconButton } from './IconButton.tsx';
import { useConfirm } from './Confirm.tsx';
import { useModal } from './modal.ts';
import type { BoardStore } from './store.ts';

const imageUrl = (id: string) => '/api/images/' + encodeURIComponent(id);
function Preview({ id, close }: { id: string; close: () => void }) {
  const ref = useModal();
  return (
    <dialog
      className="image-preview"
      ref={ref}
      aria-label={msg('Image attachment')}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <IconButton label={msg('Close')} onClick={close}>
        <X size={20} />
      </IconButton>
      <img src={imageUrl(id)} alt={msg('Image attachment')} />
    </dialog>
  );
}

export function NoteImages({
  todo,
  store,
  children,
}: {
  todo: Todo;
  store: BoardStore;
  children: ReactNode;
}) {
  const [confirmDialog, confirm] = useConfirm();
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const offline = store.getState().offline;
  const ids = todo.imageIds ?? [];
  async function upload(files: File[]) {
    if (busy || !files.length) return;
    if (offline) {
      setError(msg('Images require a connection.'));
      return;
    }
    setError('');
    setBusy(true);
    try {
      for (const file of files) {
        if (
          file.size > 12 * 1024 * 1024 ||
          !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)
        )
          throw Error();
        const response = await fetch('/api/todos/' + todo.id + '/images', {
          method: 'POST',
          body: file,
        });
        if (!response.ok) throw Error();
      }
    } catch {
      setError(msg('Image upload failed. Use JPEG, PNG or WebP up to 12 MiB.'));
    } finally {
      setBusy(false);
      void store.refresh();
    }
  }
  async function remove(id: string) {
    if (!(await confirm(msg('Remove this image permanently?'), msg('Remove image')))) return;
    setError('');
    try {
      const response = await fetch(imageUrl(id), { method: 'DELETE' });
      if (!response.ok) throw Error();
      await store.refresh();
    } catch {
      setError(msg('Could not remove image.'));
    }
  }
  return (
    <div
      className="note-images"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault();
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault();
          void upload(Array.from(e.dataTransfer.files));
        }
      }}
      onPaste={(e) => {
        const files = Array.from(e.clipboardData.files);
        if (files.length) {
          e.preventDefault();
          void upload(files);
        }
      }}
    >
      {children}
      <div className="attachments">
        {!offline &&
          ids.map((id) => (
            <div className="attachment" key={id}>
              <button
                type="button"
                aria-label={msg('Enlarge image')}
                onClick={() => setPreview(id)}
              >
                <img src={imageUrl(id) + '?size=thumb'} alt={msg('Image attachment')} />
              </button>
              <IconButton label={msg('Remove image')} onClick={() => void remove(id)}>
                <X size={14} />
              </IconButton>
            </div>
          ))}
        <input
          hidden
          ref={input}
          type="file"
          aria-label={msg('Add image')}
          accept="image/jpeg,image/png,image/webp"
          multiple
          onChange={(e) => {
            void upload(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
        <button
          type="button"
          className="date-action"
          disabled={offline || busy || ids.length >= 8}
          onClick={() => input.current?.click()}
        >
          <ImagePlus size={16} />
          {msg('Add image')}
        </button>
      </div>
      {busy && <span role="status">{msg('Uploading image…')}</span>}
      {offline && <span>{msg('Images require a connection.')}</span>}
      {error && <span role="alert">{error}</span>}
      {preview && ids.includes(preview) && <Preview id={preview} close={() => setPreview(null)} />}
      {confirmDialog}
    </div>
  );
}
