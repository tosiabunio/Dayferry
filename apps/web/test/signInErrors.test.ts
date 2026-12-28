import { describe, expect, it } from 'vitest';
import { signInErrorMessage } from '../src/signInErrors.ts';

describe('signInErrorMessage', () => {
  it('says nothing without an error', () => {
    expect(signInErrorMessage('')).toBeNull();
    expect(signInErrorMessage('?other=1')).toBeNull();
  });

  it('explains a refused account', () => {
    expect(signInErrorMessage('?auth_error=refused')).toMatch(/not allowed/);
  });

  it('treats an unknown error as a failure', () => {
    expect(signInErrorMessage('?auth_error=gibberish')).toMatch(/did not work/);
  });
});
