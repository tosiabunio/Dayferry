import { msg, subscribeLanguage, language } from './i18n.ts';
import type { CurrentUser, SessionInfo } from '@dayferry/domain';
import { useSyncExternalStore, useCallback, useEffect, useState } from 'react';
import { api, ApiError } from './api.ts';
import { Board } from './Board.tsx';
import { rememberedUser, rememberUser } from './device.ts';
import { SignIn } from './SignIn.tsx';

type State =
  | { kind: 'loading' }
  | { kind: 'unreachable' }
  | { kind: 'ready'; session: SessionInfo }
  /** The server is out of reach, but this device was signed in: the board opens as last seen. */
  | { kind: 'offline'; user: CurrentUser };

export function App() {
  useSyncExternalStore(subscribeLanguage, language);
  const [state, setState] = useState<State>({ kind: 'loading' });

  const load = useCallback(async () => {
    try {
      const session = await api.session();
      rememberUser(session.user);
      setState({ kind: 'ready', session });
    } catch (err) {
      const user =
        err instanceof ApiError && err.unreachable ? rememberedUser<CurrentUser>() : null;
      setState(user ? { kind: 'offline', user } : { kind: 'unreachable' });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (state.kind === 'loading') return <div className="splash" aria-busy="true" />;
  if (state.kind === 'unreachable')
    return (
      <main className="centered">
        <div className="card">
          <h1 className="wordmark">Dayferry</h1>
          <p className="muted">{msg('Dayferry cannot be reached. Check the connection.')}</p>
          <button type="button" className="button" onClick={() => void load()}>
            {msg('Try again')}
          </button>
        </div>
      </main>
    );

  const user = state.kind === 'offline' ? state.user : state.session.user;
  if (!user && state.kind === 'ready')
    return <SignIn options={state.session.signIn} onSignedIn={load} />;
  if (!user) return null;
  return <Board key={user.id} user={user} onSessionEnded={() => void load()} onSignOut={load} />;
}
