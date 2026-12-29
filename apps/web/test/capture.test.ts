import { it, expect } from 'vitest';
import { captureFields } from '../src/Capture.tsx';
it('preserves shared links in notes for URL-only and text-only senders', () => {
  const url = 'https://example.com/?a=1&b=2';
  for (const data of [
    { url },
    { text: url },
    { text: url, url },
    { title: 'Reading', text: url, url },
  ]) {
    expect(captureFields(new URLSearchParams(data).toString()).notes).toBe(url);
  }
});
it('keeps multiline content and literal markup without duplicating an embedded link', () => {
  const text = 'Read this\nhttps://example.com';
  expect(
    captureFields(new URLSearchParams({ text, url: 'https://example.com' }).toString()),
  ).toEqual({ title: 'Read this', notes: text });
  expect(captureFields('title=%3Cb%3Etext%3C%2Fb%3E').title).toBe('<b>text</b>');
});
