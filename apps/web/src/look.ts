import { msg } from './i18n.ts';
import type { Settings, Theme } from '@dayferry/domain';

/** The preferences that change how the app looks, applied to the root element. */
export type Look = Pick<Settings, 'theme' | 'textSize' | 'spacing' | 'ruledLines' | 'accent'>;

/** The accent the app comes with, which an empty `accent` setting means. */
export const DEFAULT_ACCENT = '#e8743b';

/** The accents offered in the preferences; any other colour can be picked as well. */
export const ACCENTS: readonly { name: string; value: string }[] = [
  {
    get name() {
      return msg('Orange');
    },
    value: '',
  },
  {
    get name() {
      return msg('Red');
    },
    value: '#e5484d',
  },
  {
    get name() {
      return msg('Pink');
    },
    value: '#d6409f',
  },
  {
    get name() {
      return msg('Violet');
    },
    value: '#8e4ec6',
  },
  {
    get name() {
      return msg('Blue');
    },
    value: '#3e63dd',
  },
  {
    get name() {
      return msg('Teal');
    },
    value: '#12a594',
  },
  {
    get name() {
      return msg('Green');
    },
    value: '#46a758',
  },
];

/**
 * The background each theme's accent must stand out on: the one closest to it in lightness,
 * where text in the accent is hardest to read (dialogs in the dark theme, the board in the light).
 */
const BACKGROUNDS: Record<Theme, string> = { dark: '#282724', light: '#f7f5f0' };
/** Text on an accent background is this or white, whichever reads better. */
const DARK_TEXT = '#151413';
const WHITE = '#ffffff';
/** What text in the accent colour must reach against the background: WCAG AA for body text. */
const TEXT_CONTRAST = 4.5;
/** The colour the browser draws its own bars in, by theme. */
const BROWSER_COLOURS: Record<Theme, string> = { light: '#f7f5f0', dark: '#151413' };
/** Remembered in this browser, so the next visit starts in this look before the settings arrive. */
const STORAGE_KEY = 'my2do-look';

type Rgb = [number, number, number];

function parse(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const toHex = (rgb: Rgb): string =>
  `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;

/** Relative luminance, as WCAG defines it. */
function luminance(hex: string): number {
  const [r, g, b] = parse(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The contrast ratio of two colours, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb =>
  a.map((c, i) => c + (b[i]! - c) * t) as unknown as Rgb;

/**
 * The accent to use in a theme for a chosen colour, and the text that goes on it. The colour is
 * lightened in the dark theme and darkened in the light one only as far as text in it needs to
 * be readable, so most colours stay as chosen in one theme or both.
 */
export function accentColours(base: string, theme: Theme): { accent: string; accentText: string } {
  const background = BACKGROUNDS[theme];
  const towards: Rgb = theme === 'dark' ? [255, 255, 255] : [0, 0, 0];
  const start = parse(base);
  let accent = base.toLowerCase();
  for (let step = 1; step <= 100 && contrast(accent, background) < TEXT_CONTRAST; step++)
    accent = toHex(mix(start, towards, step / 100));
  const accentText = contrast(WHITE, accent) >= contrast(DARK_TEXT, accent) ? WHITE : DARK_TEXT;
  return { accent, accentText };
}

/** What the root element is given for a look; public/theme.js applies the same before drawing. */
export interface StoredLook {
  theme: Theme;
  text: string;
  spacing: string;
  ruled: string;
  accent: string;
  accentText: string;
}

export function storedLook(look: Look): StoredLook {
  const { accent, accentText } = accentColours(look.accent || DEFAULT_ACCENT, look.theme);
  return {
    theme: look.theme,
    text: look.textSize,
    spacing: look.spacing,
    ruled: String(look.ruledLines),
    accent,
    accentText,
  };
}

/** Shows the app in a look, and remembers it in this browser for the next visit. */
export function applyLook(look: Look): void {
  const stored = storedLook(look);
  const root = document.documentElement;
  root.dataset.theme = stored.theme;
  root.dataset.text = stored.text;
  root.dataset.spacing = stored.spacing;
  root.dataset.ruled = stored.ruled;
  root.style.setProperty('--accent', stored.accent);
  root.style.setProperty('--accent-text', stored.accentText);
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'))
    meta.content = BROWSER_COLOURS[look.theme];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Storage may be unavailable; the look still applies for this visit.
  }
}
