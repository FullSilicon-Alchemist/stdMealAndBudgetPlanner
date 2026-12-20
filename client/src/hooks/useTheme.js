import { useEffect, useState } from 'react';

const STORAGE_KEY = 'mbp-theme';
const MODES = ['auto', 'light', 'dark'];

export function useTheme() {
  const [mode, setMode] = useState(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      return MODES.includes(saved) ? saved : 'auto';
    } catch {
      return 'auto';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (mode === 'auto') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', mode);
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // ignore storage errors in restricted environments
    }
  }, [mode]);

  const cycleTheme = () => {
    setMode((prev) => MODES[(MODES.indexOf(prev) + 1) % MODES.length]);
  };

  return { mode, setMode, cycleTheme };
}
