import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers.ts';

let t: TestApp | undefined;
afterEach(async () => {
  await t?.close();
  t = undefined;
});

describe('security headers', () => {
  it('come with every answer', async () => {
    t = await startApp();
    const res = await t.app.inject({ url: '/api/health' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['content-security-policy']).toContain("script-src 'self'");
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(res.headers['strict-transport-security']).toBeUndefined();
  });

  it('include HSTS when served over HTTPS', async () => {
    t = await startApp({ PUBLIC_URL: 'https://todo.example.com' });
    const res = await t.app.inject({ url: '/api/health' });
    expect(res.headers['strict-transport-security']).toBe('max-age=31536000');
  });
});

describe('the web app’s files', () => {
  it('are served, with the page for any other address, but not for a missing built file', async () => {
    const dist = mkdtempSync(path.join(tmpdir(), 'my2do-web-'));
    try {
      mkdirSync(path.join(dist, 'assets'));
      writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>Dayferry</title>');
      writeFileSync(path.join(dist, 'sw.js'), '// service worker');
      writeFileSync(path.join(dist, 'assets', 'index-abc.js'), '// app');
      t = await startApp({ WEB_DIST: dist });

      const worker = await t.app.inject({ url: '/sw.js' });
      expect(worker.statusCode).toBe(200);
      expect(worker.headers['content-type']).toContain('javascript');
      expect(worker.headers['cache-control']).toBe('public, max-age=0');
      expect((await t.app.inject({ url: '/assets/index-abc.js' })).statusCode).toBe(200);

      const page = await t.app.inject({ url: '/some/where' });
      expect(page.statusCode).toBe(200);
      expect(page.body).toContain('<title>Dayferry</title>');

      const gone = await t.app.inject({ url: '/assets/index-old.js' });
      expect(gone.statusCode).toBe(404);
      expect(gone.headers['content-type']).toContain('application/json');
    } finally {
      rmSync(dist, { recursive: true, force: true });
    }
  });
});
