import type { CSSProperties } from 'react';

// מיקום השדות על הטופס המקורי של ועדת השיפוט (public/files/trainee-feedback-1/2.png), בנקודות PDF
const W = 594.96;
const H = 841.92;
type Box = readonly [left: number, top: number, right: number, bottom: number];

export const LINES = {
  trainee: [306, 88, 503, 103.5],
  mentor: [36, 88, 234, 103.5],
  competition: [302, 112, 504, 128],
  location: [156, 112, 254, 128],
  date: [36, 112, 109, 128],
  role: [222, 136, 497, 152],
  sessionNo: [36, 136, 135, 152],
  moreAt: [36, 766, 381, 781],
  mentorSign: [306, 784, 489, 809],
  traineeSign: [36, 784, 220, 809],
  trainee2: [243, 77, 503, 93],
  date2: [36, 77, 195, 93],
} satisfies Record<string, Box>;
export const NOTES = {
  strengths: [44, 555, 551, 592],
  improve: [44, 617, 551, 654],
  notes: [44, 679, 551, 716],
} satisfies Record<string, Box>;
export const CHECKS = { ready: [545.5, 747, 558, 759.5], more: [545.5, 768, 558, 780.5] } satisfies Record<string, Box>;

// מרכזי העיגולים: עמודה לכל ציון (לפי סדר SCALE: 1, 2, 3, 4, ל"ר), ושורה לכל סעיף
export const MARK_X = [157.6, 130.6, 103.6, 76.6, 49.8];
const rows = (page: 1 | 2, ys: Record<string, number>) => Object.fromEntries(Object.entries(ys).map(([k, y]) => [k, { page, y }]));
export const MARK_ROWS: Record<string, { page: 1 | 2; y: number }> = {
  ...rows(1, { rules: 220, violations: 244, role: 268, position: 310.6, focus: 334.6, timing: 363.2, punctual: 409.6, appearance: 433.6, neutral: 457.6, team: 481.7 }),
  ...rows(2, { 'p-punctual': 160.6, 'p-lists': 184.6, 'p-room': 212.9, 'p-problems': 245.4, 'p-schedule': 273.9, 'p-people': 302.4 }),
  ...rows(2, { 'h-briefing': 360.2, 'h-pressure': 400.1, 'h-dq': 428.5, 'h-learning': 452.5, 'h-judgement': 476.5 }),
  ...rows(2, { 's-system': 523.5, 's-pace': 551.5, 's-voice': 575.5, 's-focus': 599.6, 's-problems': 628, 's-team': 656.4 }),
};

const pct = (n: number, of: number) => `${((n / of) * 100).toFixed(3)}%`;
export const at = ([l, t, r, b]: Box): CSSProperties => ({ left: pct(l, W), top: pct(t, H), width: pct(r - l, W), height: pct(b - t, H) });
export const markAt = (key: string, col: number, half = 9.3): CSSProperties => at([MARK_X[col] - half, MARK_ROWS[key].y - half, MARK_X[col] + half, MARK_ROWS[key].y + half]);
export const pt = (size: number) => `${((size / W) * 100).toFixed(3)}cqw`;

const CHAR = 0.55; // רוחב תו ממוצע ביחס לגודל הגופן
export const lineSize = (text: string, box: Box) => Math.min(10, Math.max(5, (box[2] - box[0]) / (Math.max(1, text.length) * CHAR)));

export const NOTE_MAX = 600;
// גודל הגופן הגדול ביותר שבו הטקסט נכנס למסגרת, או null אם הוא ארוך מדי
export function noteSize(text: string) {
  const [l, t, r, b] = NOTES.strengths;
  for (const size of [9, 8, 7, 6]) {
    const lines = text.split('\n').reduce((n, x) => n + Math.max(1, Math.ceil((x.length * size * CHAR) / (r - l))), 0);
    if (lines * size * 1.2 <= b - t) return size;
  }
  return null;
}
