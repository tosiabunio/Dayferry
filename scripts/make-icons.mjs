// Draws the app's icons as PNG files in apps/web/public, from the same mark as favicon.svg:
// a white tick on the accent. Run with `node scripts/make-icons.mjs` after changing the mark;
// it uses the browser that Playwright installs for the end-to-end tests.
import { chromium } from '@playwright/test';
import path from 'node:path';

const out = path.resolve(import.meta.dirname, '../apps/web/public');
const ACCENT = '#e8743b';
const TICK = 'M9 16.5l4.5 4.5L23 11.5';

/**
 * The mark on a 32-unit grid. `full` fills the square, for icons the system crops to its own
 * shape (maskable, Apple's); otherwise the square has rounded corners on a clear background.
 * `scale` shrinks the tick toward the middle, to keep it inside a maskable icon's safe zone.
 */
const mark = ({ full, scale = 1 }) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%">
  <rect width="32" height="32" rx="${full ? 0 : 7}" fill="${ACCENT}"/>
  <g transform="translate(16 16) scale(${scale}) translate(-16 -16)">
    <path d="${TICK}" fill="none" stroke="#fff" stroke-width="3.2"
      stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;

const icons = [
  { file: 'icon-192.png', size: 192, full: false },
  { file: 'icon-512.png', size: 512, full: false },
  { file: 'icon-maskable-512.png', size: 512, full: true, scale: 0.75 },
  { file: 'apple-touch-icon.png', size: 180, full: true, scale: 0.85 },
];

const browser = await chromium.launch();
try {
  for (const icon of icons) {
    const page = await browser.newPage({ viewport: { width: icon.size, height: icon.size } });
    await page.setContent(
      `<html><body style="margin:0;background:transparent">${mark(icon)}</body></html>`,
    );
    await page.screenshot({ path: path.join(out, icon.file), omitBackground: !icon.full });
    await page.close();
    console.log(`${icon.file} (${icon.size}×${icon.size})`);
  }
} finally {
  await browser.close();
}
