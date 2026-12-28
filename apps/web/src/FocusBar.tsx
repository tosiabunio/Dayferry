import { useEffect, useRef, useState } from 'react';
import { X, SlidersHorizontal, RotateCcw } from 'lucide-react';
import type { Todo } from '@dayferry/domain';
import {
  breakMinutes,
  breakSession,
  preference,
  displayTime,
  fresh,
  remaining,
  restoreTimer,
  toggle,
} from './timer.ts';
import { msg } from './i18n.ts';
import { IconButton } from './IconButton.tsx';

const KEY = 'dayferry-focus-clock';
export function FocusBar({
  tasks,
  linked,
  link,
  active,
  exit,
  hide,
  setHide,
  tint,
  setTint,
}: {
  tasks: Todo[];
  linked: string;
  link: (value: string) => void;
  active: boolean;
  exit: () => void;
  hide: boolean;
  setHide: (value: boolean) => void;
  tint: string;
  setTint: (value: string) => void;
}) {
  const [clock, setClock] = useState(() => restoreTimer(sessionStorage.getItem(KEY)));
  const [now, setNow] = useState(Date.now);
  const [sound, setSound] = useState(() => sessionStorage.getItem(KEY + '-audio') === '1');
  const [notify, setNotify] = useState(() => sessionStorage.getItem(KEY + '-notify') === '1');
  const [showTimer, setShowTimer] = useState(() => localStorage.getItem(KEY + '-visible') !== '0');
  const [short, setShort] = useState(() => preference(localStorage.getItem(KEY + '-short'), 5));
  const [long, setLong] = useState(() => preference(localStorage.getItem(KEY + '-long'), 15));
  const [auto, setAuto] = useState(() => sessionStorage.getItem(KEY + '-auto') === '1');
  const [count, setCount] = useState(() => Number(sessionStorage.getItem(KEY + '-count')) || 0);
  const length = breakMinutes(count, short, long);
  const [settings, setSettings] = useState(false);
  const [custom, setCustom] = useState(String(clock.minutes));
  const audio = useRef<AudioContext | null>(null);
  const alerted = useRef<number | null>(null);
  const ms = remaining(clock, now);
  const running = clock.deadline !== null;
  const finished = ms === 0;
  const idle = !running && clock.phase === 'work' && ms === clock.minutes * 60000;
  const time = displayTime(ms);
  const endText = clock.phase === 'break' ? msg('Break finished') : msg('Session finished');
  function unlock() {
    if (!window.AudioContext) return;
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume().catch(() => {});
    } catch {
      /* Sound is optional. */
    }
  }
  useEffect(
    () => () => {
      void audio.current?.close();
    },
    [],
  );
  useEffect(() => {
    sessionStorage.setItem(KEY, JSON.stringify(clock));
    sessionStorage.setItem(KEY + '-audio', sound ? '1' : '0');
    sessionStorage.setItem(KEY + '-notify', notify ? '1' : '0');
  }, [clock, sound, notify]);
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    const interval = setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('pageshow', tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('pageshow', tick);
    };
  }, [running]);
  useEffect(() => {
    if (idle) return;
    const old = document.title;
    document.title = (finished ? endText : time) + ' · Dayferry';
    return () => {
      document.title = old;
    };
  }, [idle, time, finished, endText]);
  useEffect(() => {
    if (!finished || !clock.deadline || alerted.current === clock.deadline) return;
    alerted.current = clock.deadline;
    const completed = count + Number(clock.phase === 'work');
    setCount(completed);
    sessionStorage.setItem(KEY + '-count', String(completed));
    // After sleep start only the next phase; do not fabricate elapsed work.
    const next =
      clock.phase === 'work'
        ? breakSession(clock.minutes, breakMinutes(completed, short, long))
        : fresh(clock.minutes);
    setClock(auto ? toggle(next, Date.now()) : { ...clock, deadline: null, remaining: 0 });
    if (sound && audio.current) {
      const ctx = audio.current;
      const osc = ctx.createOscillator(),
        gain = ctx.createGain();
      gain.gain.value = 0.12;
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
      osc.frequency.value = 660;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.8);
    }
    if (notify && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification('Dayferry', { body: endText });
      } catch {
        void navigator.serviceWorker
          ?.getRegistration()
          .then((r) => r?.showNotification('Dayferry', { body: endText }))
          .catch(() => {});
      }
    }
  }, [clock, finished, sound, notify, endText, count, auto, short, long]);
  function start(session = clock) {
    if (sound) unlock();
    const at = Date.now();
    setNow(at);
    setClock(toggle(session, at));
  }
  function choose(value: string) {
    setCustom(value);
    const minutes = Number(value);
    if (Number.isInteger(minutes) && minutes > 0 && minutes <= 180) setClock(fresh(minutes));
  }
  if (!active)
    return idle ? null : (
      <button type="button" className="focus-mini" onClick={exit}>
        {finished ? endText : time} · {msg('Focus mode')}
      </button>
    );
  return (
    <header className="focus-header">
      <div className="focus-line">
        <IconButton label={msg('Exit focus mode')} onClick={exit}>
          <X size={20} />
        </IconButton>
        <strong>{msg('Focus mode')}</strong>
        <IconButton
          label={msg('Focus settings')}
          aria-expanded={settings}
          onClick={() => setSettings(!settings)}
        >
          <SlidersHorizontal size={18} />
        </IconButton>
      </div>
      {settings && (
        <div className="focus-options">
          <label>
            {msg('Focus task')}{' '}
            <select className="input" value={linked} onChange={(e) => link(e.target.value)}>
              <option value="">{msg('No task')}</option>
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.text}
                </option>
              ))}
            </select>
          </label>
          {(['short', 'long'] as const).map((kind) => (
            <label key={kind}>
              {kind === 'short' ? msg('Short break (min)') : msg('Long break (min)')}
              <input
                className="input"
                type="number"
                min={1}
                max={180}
                defaultValue={kind === 'short' ? short : long}
                onChange={(e) => {
                  if (e.target.value && e.target.validity.valid) {
                    const value = Number(e.target.value);
                    (kind === 'short' ? setShort : setLong)(value);
                    localStorage.setItem(KEY + '-' + kind, String(value));
                  }
                }}
                onBlur={(e) => {
                  e.target.value = String(kind === 'short' ? short : long);
                }}
              />
            </label>
          ))}
          <label>
            <input
              type="checkbox"
              checked={auto}
              onChange={(e) => {
                setAuto(e.target.checked);
                sessionStorage.setItem(KEY + '-auto', e.target.checked ? '1' : '0');
              }}
            />
            {msg('Automatic cycles')}
          </label>
          <button
            className="date-action"
            onClick={() => {
              setCount(0);
              sessionStorage.removeItem(KEY + '-count');
            }}
          >
            {msg('Reset count')}
          </button>
          <label>
            <input
              type="checkbox"
              checked={showTimer}
              disabled={!idle}
              onChange={(e) => {
                setShowTimer(e.target.checked);
                localStorage.setItem(KEY + '-visible', e.target.checked ? '1' : '0');
              }}
            />
            {msg('Show timer')}
          </label>
          <label>
            {msg('Background')}{' '}
            <select className="input" value={tint} onChange={(e) => setTint(e.target.value)}>
              <option value="plain">{msg('Paper')}</option>
              <option value="sea">{msg('Sea')}</option>
              <option value="leaf">{msg('Forest')}</option>
              <option value="sand">{msg('Sand')}</option>
            </select>
          </label>
          <label>
            <input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} />
            {msg('Hide completed')}
          </label>
          <label>
            <input
              type="checkbox"
              checked={sound}
              onChange={(e) => {
                if (e.target.checked) unlock();
                setSound(e.target.checked);
              }}
            />
            {msg('Play a sound')}
          </label>
          {'Notification' in window && (
            <label>
              <input
                type="checkbox"
                checked={notify}
                onChange={async (e) => {
                  if (!e.target.checked) {
                    setNotify(false);
                    return;
                  }
                  try {
                    setNotify((await Notification.requestPermission()) === 'granted');
                  } catch {
                    setNotify(false);
                  }
                }}
              />
              {msg('System notifications')}
            </label>
          )}
        </div>
      )}
      {(showTimer || !idle) && (
        <div className="focus-line focus-controls">
          {clock.phase === 'break' && !finished && <span>{msg('Break')}</span>}
          {count > 0 && <small>{msg('Sessions: {0}', count)}</small>}
          <span role="timer">{time}</span>
          {finished ? (
            <>
              <span role="status">{endText}</span>
              {clock.phase === 'work' && (
                <button
                  className="button"
                  onClick={() => start(breakSession(clock.minutes, length))}
                >
                  {msg('{0} min break', length)}
                </button>
              )}
            </>
          ) : (
            <button
              className="button"
              disabled={idle && Number(custom) !== clock.minutes}
              onClick={() => start()}
            >
              {running ? msg('Pause') : idle ? msg('Start') : msg('Resume')}
            </button>
          )}
          <IconButton
            label={msg('Reset timer')}
            onClick={() => {
              setCustom(String(clock.minutes));
              setClock(fresh(clock.minutes));
            }}
          >
            <RotateCcw size={17} />
          </IconButton>
        </div>
      )}
      {idle && showTimer && (
        <div className="focus-line focus-options">
          {[15, 25, 45, 60].map((n) => (
            <button
              type="button"
              className="date-action"
              aria-pressed={Number(custom) === n}
              key={n}
              onClick={() => choose(String(n))}
            >
              {n}
            </button>
          ))}
          <label>
            <input
              type="number"
              aria-label={msg('Custom minutes')}
              min={1}
              max={180}
              className="input"
              value={custom}
              onChange={(e) => choose(e.target.value)}
            />{' '}
            min
          </label>
        </div>
      )}
    </header>
  );
}
