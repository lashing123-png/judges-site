import { parseInternationalComps, serializeInternationalComps } from './internationalComps';

// קורסים/סמינרים ותחרויות בינ״ל נשמרים בכרטיס של כל שופט/ת: courses = שורה לכל קורס, internationalComps = JSON.
// כאן קוראים וכותבים אותם כפעילות אחת עם רשימת משתתפים
export type ActivityKind = 'course' | 'intl';
export type Activity = { kind: ActivityKind; name: string; year: string; location: string };
type Card = { courses: string; internationalComps: string };

const one = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim();
export const cleanActivity = (a: Activity): Activity => ({ kind: a.kind === 'intl' ? 'intl' : 'course', name: one(a.name), year: one(a.year), location: one(a.location) });

export const activityLabel = (a: Activity) => [a.name, a.location, a.year].filter(Boolean).join(', ');
export const activityKey = (a: Activity) => `${a.kind}|${a.kind === 'course' ? activityLabel(a) : JSON.stringify([a.name, a.year, a.location])}`;

export function activitiesOf(card: Card): Activity[] {
  return [
    ...card.courses.split(/\r?\n/).map(one).filter(Boolean).map((name) => ({ kind: 'course' as const, name, year: '', location: '' })),
    ...parseInternationalComps(card.internationalComps).map((c) => cleanActivity({ kind: 'intl', ...c })),
  ];
}

// הערך החדש של השדה בכרטיס, או null אם אין מה לשנות
export function withActivity(card: Card, a: Activity, present: boolean): Partial<Card> | null {
  const key = activityKey(a);
  if (activitiesOf(card).some((x) => activityKey(x) === key) === present) return null;
  if (a.kind === 'course') {
    const lines = card.courses.split(/\r?\n/).filter((l) => l.trim());
    return { courses: (present ? [...lines, activityLabel(a)] : lines.filter((l) => one(l) !== activityLabel(a))).join('\n') };
  }
  const list = parseInternationalComps(card.internationalComps);
  return {
    internationalComps: serializeInternationalComps(
      present ? [...list, { name: a.name, year: a.year, location: a.location }] : list.filter((c) => activityKey(cleanActivity({ kind: 'intl', ...c })) !== key),
    ),
  };
}
