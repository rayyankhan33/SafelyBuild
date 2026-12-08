// Light / dark theme. The choice is remembered on this device; with no choice the system setting is followed.
import { useEffect, useState } from 'react';

const KEY = 'sb_theme';
const stored = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const system = () => (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');


export function useTheme() {
  const [theme, setTheme] = useState(() => stored() ?? system());
  useEffect(() => {
    if (stored()) return undefined;
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const on = () => setTheme(mq.matches ? 'dark' : 'light');
    mq?.addEventListener?.('change', on);
    return () => mq?.removeEventListener?.('change', on);
  }, []);
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(KEY, next); } catch { /* private mode: not remembered */ }
    document.documentElement.dataset.theme = next;
    setTheme(next);
  };
  return [theme, toggle];
}
