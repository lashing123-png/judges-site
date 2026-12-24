import { HEAD_TRAINEE, PLACING_TRAINEE, STARTER_TRAINEE, STROKE_TRAINEE } from './constants';

export type Position = { id: string; label: string; defaultRole: string; x: number; y: number };

// גאומטריית הבריכה במערכת קואורדינטות של 1000x780 (כמו בפרוטוטייפ)
export const POOL = { x: 230, y: 90, w: 600, h: 460 };
export const laneY = (i: number, n: number) => Math.round((POOL.y + (POOL.h / n) * (i + 0.5)) * 10) / 10;

// מספר המסלול ה-i מלמעלה: בבריכת 10 מסלולים 0-9, ובכל השאר מ-1
export const laneNumber = (i: number, n: number) => (n === 10 ? i : i + 1);

export function laneTimers(n: number): Position[] {
  const out: Position[] = [];
  for (let i = 0; i < n; i++)
    out.push({ id: `timer-${i + 1}-a`, label: `מודד/ת זמנים - מסלול ${laneNumber(i, n)} (צד זינוק)`, defaultRole: 'מודד/ת זמנים', x: 195, y: laneY(i, n) });
  for (let i = 0; i < n; i++)
    out.push({ id: `timer-${i + 1}-b`, label: `מודד/ת זמנים - מסלול ${laneNumber(i, n)} (צד פניות)`, defaultRole: 'מודד/ת זמנים', x: 865, y: laneY(i, n) });
  return out;
}

// תבנית ברירת מחדל לפי מספר המסלולים (המיקומים אושרו בפרוטוטייפ של 10 מסלולים).
// בכל בריכה: 2 מזניקים, 2 שופטים ראשיים, עמדת חניכה אחת למזניק/ה, לשופט/ת ראשי/ת ולמציב/ה ואחת לסגנון בכל צד, 4 שופטי סגנון (שניים בכל צד), שופט זמן ראשי ודירוג, 2 מציבים,
// שופט/ת פניות ראשי/ת, 2 רזרבות, ומודד/ת זמנים בשני צדי כל מסלול (a = צד זינוק, b = צד פניות)
export function defaultPositions(n = 10): Position[] {
  return [
    { id: 'starter-1', label: 'מזניק/ה (1)', defaultRole: 'מזניק/ה', x: 230, y: 640 },
    { id: 'starter-2', label: 'מזניק/ה (2)', defaultRole: 'מזניק/ה', x: 280, y: 640 },
    { id: 'referee-1', label: 'שופט/ת ראשי/ת (1)', defaultRole: 'שופט/ת ראשי/ת', x: 330, y: 640 },
    { id: 'referee-2', label: 'שופט/ת ראשי/ת (2)', defaultRole: 'שופט/ת ראשי/ת', x: 380, y: 640 },
    { id: 'starter-trainee', label: STARTER_TRAINEE, defaultRole: STARTER_TRAINEE, x: 180, y: 640 },
    { id: 'referee-trainee', label: HEAD_TRAINEE, defaultRole: HEAD_TRAINEE, x: 430, y: 640 },
    { id: 'chief-timer', label: 'שופט זמן ראשי ודירוג', defaultRole: 'שופט זמן ראשי ודירוג', x: 230, y: 700 },
    { id: 'reserve', label: 'רזרבה (1)', defaultRole: 'רזרבה', x: 330, y: 700 },
    { id: 'reserve-2', label: 'רזרבה (2)', defaultRole: 'רזרבה', x: 380, y: 700 },
    { id: 'placing', label: 'מציב/ה (1)', defaultRole: 'הצבות', x: 110, y: 60 },
    { id: 'placing-2', label: 'מציב/ה (2)', defaultRole: 'הצבות', x: 160, y: 60 },
    { id: 'placing-trainee', label: 'מציב/ה בחניכה', defaultRole: PLACING_TRAINEE, x: 60, y: 60 },
    { id: 'chief-turn', label: 'שופט/ת פניות ראשי/ת', defaultRole: 'שופט/ת פניות ראשי', x: 925, y: 60 },
    ...laneTimers(n),
    { id: 'stroke-1', label: 'שופט/ת סגנון - צד עליון א׳', defaultRole: 'סגנון', x: 400, y: 55 },
    { id: 'stroke-trainee', label: 'שופט/ת סגנון בחניכה - צד עליון', defaultRole: STROKE_TRAINEE, x: 450, y: 55 },
    { id: 'stroke-2', label: 'שופט/ת סגנון - צד עליון ב׳', defaultRole: 'סגנון', x: 680, y: 55 },
    { id: 'stroke-3', label: 'שופט/ת סגנון - צד תחתון א׳', defaultRole: 'סגנון', x: 400, y: 595 },
    { id: 'stroke-trainee-2', label: 'שופט/ת סגנון בחניכה - צד תחתון', defaultRole: STROKE_TRAINEE, x: 450, y: 595 },
    { id: 'stroke-4', label: 'שופט/ת סגנון - צד תחתון ב׳', defaultRole: 'סגנון', x: 680, y: 595 },
  ];
}

export function validatePositions(a: unknown): Position[] {
  if (!Array.isArray(a)) throw new Error('צריך להיות מערך של עמדות');
  const ids = new Set<string>();
  a.forEach((p, i) => {
    if (!p || typeof p.id !== 'string' || !/^[A-Za-z0-9_\-.~:@+]+$/.test(p.id))
      throw new Error(`עמדה ${i + 1}: id חייב להיות באותיות לועזיות, ספרות או מקפים`);
    if (ids.has(p.id)) throw new Error(`id כפול: ${p.id}`);
    ids.add(p.id);
    if (typeof p.label !== 'string' || !p.label) throw new Error(`עמדה ${p.id}: חסר label`);
    if (typeof p.defaultRole !== 'string') throw new Error(`עמדה ${p.id}: חסר defaultRole`);
    if (typeof p.x !== 'number' || typeof p.y !== 'number') throw new Error(`עמדה ${p.id}: x ו-y חייבים להיות מספרים`);
  });
  return a as Position[];
}
