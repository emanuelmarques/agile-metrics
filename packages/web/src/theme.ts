import { useSyncExternalStore } from 'react';

const light = {
  text: '#131416', muted: '#5b6068', grid: '#e8ebf0', surface: '#ffffff', neutral: '#b9b9b9',
  series: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
  good: '#0aac23', warning: '#fbb315', serious: '#f18a59', critical: '#dc3c3d',
};
const dark: typeof light = {
  text: '#f2f3f5', muted: '#a3aab5', grid: '#2b3038', surface: '#16181c', neutral: '#5c5c5c',
  series: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
  good: '#0aac23', warning: '#fbb315', serious: '#f18a59', critical: '#dc3c3d',
};

export type Theme = typeof light;
export type ThemeChoice = 'system' | 'light' | 'dark';

const query = () => window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

export function themeChoice(): ThemeChoice {
  const stored = localStorage.getItem('theme');
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

/** The stylesheet follows the system unless the page says otherwise. */
function apply(choice: ThemeChoice) {
  if (choice === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = choice;
}
apply(themeChoice());

export function setThemeChoice(choice: ThemeChoice) {
  localStorage.setItem('theme', choice);
  apply(choice);
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  const media = query();
  media.addEventListener('change', notify);
  listeners.add(notify);
  return () => {
    media.removeEventListener('change', notify);
    listeners.delete(notify);
  };
}

export const useThemeChoice = () => useSyncExternalStore(subscribe, themeChoice);

export function useTheme(): Theme {
  const isDark = useSyncExternalStore(subscribe, () => (themeChoice() === 'system' ? query().matches : themeChoice() === 'dark'));
  return isDark ? dark : light;
}
