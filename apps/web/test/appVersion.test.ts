import { expect, test } from 'vitest';
import { appVersion } from '../src/appVersion.ts';

test('version shows at least three digits and preserves larger build numbers', () => {
  expect(appVersion('7')).toBe('1.0.007');
  expect(appVersion('123')).toBe('1.0.123');
  expect(appVersion('1000')).toBe('1.0.1000');
});

test('local builds and invalid values use the unnumbered version', () => {
  expect(appVersion()).toBe('1.0.000');
  expect(appVersion('')).toBe('1.0.000');
  expect(appVersion('12a')).toBe('1.0.000');
});
