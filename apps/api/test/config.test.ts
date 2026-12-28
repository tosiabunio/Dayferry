import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.ts';

const google = {
  GOOGLE_CLIENT_ID: 'id.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'secret',
  PUBLIC_URL: 'https://todo.example.com',
  ALLOWED_EMAIL: 'Owner@Example.com',
};

describe('configuration', () => {
  it('starts locally with defaults', () => {
    const config = loadConfig({});
    expect(config.appEnv).toBe('local');
    expect(config.google).toBeNull();
    expect(config.databasePath).toMatch(/data[\\/]my2do\.db$/);
    expect(config.rateLimitPerMinute).toBe(120);
  });

  it('builds the Google redirect address from PUBLIC_URL and lower-cases the allowed address', () => {
    const config = loadConfig({ APP_ENV: 'production', ...google });
    expect(config.google?.redirectUri).toBe('https://todo.example.com/api/auth/google/callback');
    expect(config.allowedEmail).toBe('owner@example.com');
  });

  it('refuses production without sign-in', () => {
    expect(() => loadConfig({ APP_ENV: 'production' })).toThrow(/no sign-in is configured/);
  });

  it('refuses development sign-in in production', () => {
    expect(() => loadConfig({ APP_ENV: 'production', DEV_SIGN_IN: 'true', ...google })).toThrow(
      /DEV_SIGN_IN/,
    );
  });

  it('refuses Google sign-in without an allowed address', () => {
    expect(() => loadConfig({ APP_ENV: 'production', ...google, ALLOWED_EMAIL: '' })).toThrow(
      /ALLOWED_EMAIL/,
    );
  });

  it('refuses half of the Google settings', () => {
    expect(() => loadConfig({ ...google, GOOGLE_CLIENT_SECRET: '' })).toThrow(/both/);
  });

  it('refuses a public address over plain HTTP, except localhost outside production', () => {
    expect(() => loadConfig({ ...google, PUBLIC_URL: 'http://todo.example.com' })).toThrow(/https/);
    expect(loadConfig({ ...google, PUBLIC_URL: 'http://localhost:3000' }).publicUrl).toBe(
      'http://localhost:3000',
    );
    expect(() =>
      loadConfig({ APP_ENV: 'production', ...google, PUBLIC_URL: 'http://localhost:3000' }),
    ).toThrow(/https/);
  });

  it('refuses a public address with a path', () => {
    expect(() => loadConfig({ ...google, PUBLIC_URL: 'https://example.com/todo' })).toThrow(
      /only the scheme and host/,
    );
  });

  it('turns the rate limit off with 0', () => {
    expect(loadConfig({ RATE_LIMIT_PER_MINUTE: '0' }).rateLimitPerMinute).toBeNull();
  });
});
