import type { Theme } from '@dayferry/domain';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { accentColours, ACCENTS, contrast, DEFAULT_ACCENT, storedLook } from '../src/look.ts';

const THEMES: Theme[] = ['dark', 'light'];
/** Every background of each theme that accent text may stand on. */
const BACKGROUNDS: Record<Theme, string[]> = {
  dark: ['#151413', '#1e1d1b', '#282724'],
  light: ['#f7f5f0', '#ffffff'],
};

describe('contrast', () => {
  it('measures as WCAG does', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21);
    expect(contrast('#ffffff', '#ffffff')).toBe(1);
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
    expect(contrast('#ffffff', '#767676')).toBe(contrast('#767676', '#ffffff'));
  });
});

describe('accentColours', () => {
  const offered = [...ACCENTS.map((a) => a.value || DEFAULT_ACCENT), '#ffff00', '#000080'];

  for (const theme of THEMES) {
    it(`makes every accent readable as text in the ${theme} theme, and on it`, () => {
      for (const base of offered) {
        const { accent, accentText } = accentColours(base, theme);
        for (const background of BACKGROUNDS[theme])
          expect(contrast(accent, background), `${base} on ${background}`).toBeGreaterThanOrEqual(
            4.5,
          );
        expect(contrast(accentText, accent), `text on ${base}`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }

  it('keeps a colour that is readable already', () => {
    expect(accentColours('#E8743B', 'dark')).toEqual({ accent: '#e8743b', accentText: '#151413' });
    expect(accentColours('#3e63dd', 'light').accent).toBe('#3e63dd');
  });

  it('darkens for the light theme and lightens for the dark one, only as far as needed', () => {
    const light = accentColours(DEFAULT_ACCENT, 'light');
    expect(light).toEqual({ accent: '#b0582d', accentText: '#ffffff' });
    const dark = accentColours('#3e63dd', 'dark');
    expect(contrast(dark.accent, '#282724')).toBeLessThan(5);
  });

  it('gives the stylesheet the same default accent as the code', () => {
    const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
    for (const theme of THEMES) {
      const { accent, accentText } = accentColours(DEFAULT_ACCENT, theme);
      expect(css).toContain(`--accent: ${accent};`);
      expect(css).toContain(`--accent-text: ${accentText};`);
    }
  });
});

describe('storedLook', () => {
  it('is what the root element is given, the default accent standing in for none', () => {
    expect(
      storedLook({ theme: 'light', textSize: 'l', spacing: 's', ruledLines: false, accent: '' }),
    ).toEqual({
      theme: 'light',
      text: 'l',
      spacing: 's',
      ruled: 'false',
      accent: '#b0582d',
      accentText: '#ffffff',
    });
  });
});
