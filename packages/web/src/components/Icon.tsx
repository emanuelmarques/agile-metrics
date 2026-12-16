import type { ReactNode } from 'react';
import type { ViewId } from '../views/meta.ts';

const dot = (cx: number, cy: number, r = 1.4) => <circle cx={cx} cy={cy} r={r} fill="currentColor" stroke="none" />;

// One hand-drawn set. The icon of a chart is a tiny drawing of that chart.
const ICONS = {
  dashboard: <path d="M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z" />,
  people: <><circle cx="9" cy="8" r="3" /><path d="M3.5 20a5.5 5.5 0 0 1 11 0M16 5.2a3 3 0 0 1 0 5.6M18 14.6a5.5 5.5 0 0 1 2.5 4.6" /></>,
  'aging-wip': <><path d="M4 4v16h16" />{dot(8, 16)}{dot(12, 10)}{dot(12, 15)}{dot(17, 7)}</>,
  'work-item-age': <><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></>,
  'cycle-time-scatterplot': <><path d="M4 4v16h16M7 8h13" strokeDasharray="0" />{dot(8, 15)}{dot(11, 12)}{dot(14, 16)}{dot(16, 11)}{dot(19, 13)}</>,
  'cycle-time-histogram': <path d="M4 20h16M7 20v-7M11 20V5M15 20v-10M19 20v-4" />,
  'process-behaviour': <><path d="M4 5h16M4 19h16" strokeDasharray="2 3" /><path d="M4 13l3-3 3 5 4-7 3 6 3-2" /></>,
  'flow-efficiency': <path d="M7 4h10M7 20h10M8 4v2.5c0 2.2 4 3.3 4 5.500s-4 3.300-4 5.500V20M16 4v2.500c0 2.200-4 3.300-4 5.500s4 3.300 4 5.500V20" />,
  'heat-map': (
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16" />
      <path d="M9.3 9.3h5.4v5.4H9.3zM14.7 14.7H20V20h-5.3z" fill="currentColor" />
    </>
  ),
  throughput: <path d="M4 20h16M7 20v-4M12 20v-7M17 20v-9M5 10l5-4 3 2 6-4" />,
  'throughput-histogram': <path d="M4 17h4v3H4zM10 17h4v3h-4zM10 12h4v3h-4zM10 7h4v3h-4zM16 17h4v3h-4zM16 12h4v3h-4z" />,
  wip: <path d="M12 4l8 4-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4" />,
  cfd: <path d="M4 4v16h16M4 20c5 0 6-4 9-7s5-3 7-8M4 20c6 0 9-1 11-3s3-3 5-4" />,
  'how-many': <><rect x="4" y="4" width="16" height="16" rx="4" />{dot(8.500, 8.500)}{dot(12, 12)}{dot(15.500, 15.500)}</>,
  when: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4M9 15l2 2 4-4" /></>,
  data: <><rect x="4" y="5" width="16" height="14" rx="2" /><path d="M4 10h16M4 14.500h16M10 10v9" /></>,
  datasets: <><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v12c0 1.700 3.100 3 7 3s7-1.300 7-3V6M5 12c0 1.700 3.100 3 7 3s7-1.300 7-3" /></>,
  connection: <path d="M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0zM12 16v5" />,
  filter: <path d="M4 5h16l-6 7v6l-4 2v-8z" />,
  stages: <path d="M4 5h4v14H4zM10 5h4v14h-4zM16 5h4v14h-4z" />,
  target: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" />{dot(12, 12)}</>,
  bookmark: <path d="M7 4h10v16l-5-4-5 4z" />,
  sync: <path d="M19.500 10A8 8 0 0 0 6 6.500L4 8.500M4 4v4.500h4.500M4.500 14A8 8 0 0 0 18 17.500l2-2M20 20v-4.500h-4.500" />,
  info: <><circle cx="12" cy="12" r="8" /><path d="M12 11v5" />{dot(12, 8, 1.1)}</>,
  download: <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  theme: <><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" /></>,
  open: <path d="M8 16l8-8M9 8h7v7" />,
  hide: <path d="M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6zM5 4l14 16" />,
  check: <path d="M5 12l5 5 9-10" />,
  alert: <><path d="M12 4l9 16H3zM12 10v4" />{dot(12, 17, 1.1)}</>,
  plus: <path d="M12 5v14M5 12h14" />,
  left: <path d="M19 12H5M11 6l-6 6 6 6" />,
  right: <path d="M5 12h14M13 6l6 6-6 6" />,
  trash: <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />,
  search: <><circle cx="11" cy="11" r="6" /><path d="M15.500 15.500L20 20" /></>,
} satisfies Record<ViewId, ReactNode> & Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;

/** Decorative: whatever it sits next to carries the meaning. */
export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {ICONS[name]}
    </svg>
  );
}

export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false">
      <rect width="24" height="24" rx="6" fill="var(--accent)" />
      <path d="M4 19c5 0 7-3 9-6s4-5 7-6v12z" fill="var(--on-accent)" opacity="0.45" />
      <path d="M4 19c6 0 8-1.500 10-3.500s3-3 6-3.500v7z" fill="var(--on-accent)" />
    </svg>
  );
}
