import { useSyncExternalStore } from 'react';

const light = {
  text: '#191919', muted: '#666666', grid: '#e8e8e8', surface: '#ffffff', neutral: '#b9b9b9',
  series: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
  good: '#0aac23', warning: '#fbb315', serious: '#f18a59', critical: '#dc3c3d',
};
const dark: typeof light = {
  text: '#efefef', muted: '#9c9c9c', grid: '#333333', surface: '#191919', neutral: '#5c5c5c',
  series: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
  good: '#0aac23', warning: '#fbb315', serious: '#f18a59', critical: '#dc3c3d',
};

export type Theme = typeof light;

const query = () => window.matchMedia('(prefers-color-scheme: dark)');

export function useTheme(): Theme {
  const isDark = useSyncExternalStore(
    (notify) => {
      const media = query();
      media.addEventListener('change', notify);
      return () => media.removeEventListener('change', notify);
    },
    () => query().matches,
  );
  return isDark ? dark : light;
}
