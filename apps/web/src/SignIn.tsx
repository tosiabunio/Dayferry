import { LanguagePicker } from './LanguagePicker.tsx';
import { msg } from './i18n.ts';
import type { SignInOptions } from '@dayferry/domain';
import { useState, useEffect } from 'react';
import { api } from './api.ts';
import { signInErrorMessage } from './signInErrors.ts';

export function SignIn({
  options,
  onSignedIn,
}: {
  options: SignInOptions;
  onSignedIn: () => Promise<void>;
}) {
  const [search] = useState(() => window.location.search);
  const error = signInErrorMessage(search);
  useEffect(() => {
    if (error) window.history.replaceState(null, '', window.location.pathname);
  }, [error]);
  return (
    <main className="centered">
      <div className="card">
        <h1 className="wordmark">Dayferry</h1>
        <p className="muted">{msg('One week at a time.')}</p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {options.google && (
          <a
            className="button button--primary"
            href="/api/auth/google/start"
            onClick={() => {
              if (['/focus', '/today'].includes(location.pathname))
                sessionStorage.setItem('dayferry-shortcut', location.pathname);
            }}
          >
            {msg('Sign in with Google')}
          </a>
        )}
        {options.dev && (
          <button
            type="button"
            className="button"
            onClick={async () => {
              await api.devSignIn();
              await onSignedIn();
            }}
          >
            {msg('Sign in for development')}
          </button>
        )}
        {!options.google && !options.dev && (
          <p className="muted">{msg('No way to sign in is configured on this server.')}</p>
        )}
        <LanguagePicker />
      </div>
    </main>
  );
}
