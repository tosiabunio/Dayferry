import { english } from './locales/en.ts';
import { messages, polish } from './locales/pl.ts';

// English source strings are stable lookup keys. Interpolate data after translation.
type Message = keyof typeof messages;
type LanguagePack = typeof english & { messages: Record<Message, string> | null };
export const languages = {
  en: { ...english, messages: null },
  pl: { ...polish, messages },
} satisfies Record<string, LanguagePack>;
export type Language = keyof typeof languages;
const key = 'dayferry-language';
const known = (value: string | null): value is Language =>
  !!value && Object.hasOwn(languages, value);
export function resolveLanguage(saved: string | null, preferred: readonly string[]): Language {
  if (known(saved)) return saved;
  for (const tag of preferred) {
    const code = tag.toLowerCase().split('-')[0]!;
    if (known(code)) return code;
  }
  return 'en';
}
function initial(): Language {
  if (typeof window === 'undefined') return 'en';
  let saved = null;
  try {
    saved = localStorage.getItem(key);
  } catch {
    /* Storage is optional. */
  }
  return resolveLanguage(saved, navigator.languages);
}
let current = initial();
const listeners = new Set<() => void>();
export const language = () => current;
export const pack = () => languages[current];
export const locale = () => pack().locale;
type Slots<K extends string> = K extends `${string}{${number}}${infer Tail}`
  ? [string | number, ...Slots<Tail>]
  : [];
export function msg<K extends Message>(key: K, ...args: Slots<K>): string {
  const pattern = pack().messages?.[key] ?? key;
  if (!args.length) return pattern;
  return pattern.replace(/\{(\d+)\}/g, (_, index: string) => String(args[Number(index)]));
}
export function unitName(unit: keyof typeof english.units, n: number) {
  return pack().units[unit][pack().form(n)]!;
}
function apply(next: Language) {
  current = next;
  if (typeof document !== 'undefined') document.documentElement.lang = current;
  for (const notify of listeners) notify();
}
export function setLanguage(next: string) {
  if (!known(next)) return;
  try {
    localStorage.setItem(key, next);
  } catch {
    /* Continue for this visit. */
  }
  apply(next);
}
export function subscribeLanguage(notify: () => void) {
  listeners.add(notify);
  const onStorage = (e: StorageEvent) => {
    if (e.key === key || e.key === null) apply(initial());
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(notify);
    window.removeEventListener('storage', onStorage);
  };
}
apply(current);
