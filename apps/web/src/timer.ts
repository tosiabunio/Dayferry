export interface Session {
  minutes: number;
  phase: 'work' | 'break';
  deadline: number | null;
  remaining: number;
}
export function fresh(minutes = 25, phase: Session['phase'] = 'work'): Session {
  return { minutes, phase, deadline: null, remaining: (phase === 'break' ? 5 : minutes) * 60000 };
}
export function remaining(s: Session, now: number) {
  return s.deadline === null ? s.remaining : Math.max(0, s.deadline - now);
}
export function toggle(s: Session, now: number): Session {
  if (s.deadline !== null) return { ...s, deadline: null, remaining: remaining(s, now) };
  return { ...s, deadline: now + s.remaining };
}
export function displayTime(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':');
}
export function restoreTimer(value: string | null): Session {
  try {
    const s = JSON.parse(value ?? 'null') as Session;
    if (
      s &&
      Number.isInteger(s.minutes) &&
      s.minutes > 0 &&
      s.minutes <= 180 &&
      ['work', 'break'].includes(s.phase) &&
      (s.deadline === null || Number.isFinite(s.deadline)) &&
      Number.isFinite(s.remaining) &&
      s.remaining >= 0 &&
      s.remaining <= 10800000
    )
      return s;
  } catch {
    /* Fall back to an idle timer. */
  }
  return fresh();
}

export function breakMinutes(count: number, short: number, long: number) {
  return count > 0 && count % 4 === 0 ? long : short;
}
export function breakSession(minutes: number, length: number): Session {
  return { ...fresh(minutes, 'break'), remaining: length * 60000 };
}
export function preference(raw: string | null, fallback: number) {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 180 ? n : fallback;
}
