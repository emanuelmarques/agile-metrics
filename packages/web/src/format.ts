import { dayParts, dayToIso, type Day } from '@agile/core';

export type DateFormat = 'iso' | 'dmy' | 'mdy';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const shortDay = (day: Day) => `${dayParts(day).date} ${MONTHS[dayParts(day).month]}`;
export const longDay = (day: Day) => `${shortDay(day)} ${dayParts(day).year}`;
export const monthName = (day: Day) => `${MONTHS[dayParts(day).month]} ${dayParts(day).year}`;

export function formatDay(day: Day | null, format: DateFormat): string {
  if (day === null) return '';
  const [year, month, date] = dayToIso(day).split('-');
  return format === 'dmy' ? `${date}/${month}/${year}` : format === 'mdy' ? `${month}/${date}/${year}` : `${year}-${month}-${date}`;
}

export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Only web links are followed; anything else coming from data is ignored. */
export const safeUrl = (url: string) => (/^https:\/\//.test(url) ? url : undefined);
