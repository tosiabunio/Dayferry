import { msg } from './i18n.ts';
import type { SignInError } from '@dayferry/domain';

/** What to tell the person about the `auth_error` the server sent them back with, if any. */
export function signInErrorMessage(search: string): string | null {
  const MESSAGES: Record<SignInError, string> = {
    refused: msg('That Google account is not allowed to use this Dayferry instance.'),
    unverified: msg('Google has not verified that address yet.'),
    expired: msg('The sign-in took too long. Try again.'),
    failed: msg('Signing in did not work. Try again.'),
    unavailable: msg('Google could not be reached. Try again in a moment.'),
  };

  const error = new URLSearchParams(search).get('auth_error');
  if (!error) return null;
  return Object.hasOwn(MESSAGES, error) ? MESSAGES[error as SignInError] : MESSAGES.failed;
}
