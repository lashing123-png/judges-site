import { iso, regCovers, sessionDay, sessionsOf } from './utils';

// ימי השתתפות וזכאות להחזר נסיעה.
// הכלל: הלוך וחזור לכל יום תחרות, בלי קשר למספר ההצגות. שופט/ת שקיבל/ה לינה בתחרות (גם אם רק
// בחלק מהלילות) מקבל/ת בה רק הלוך ביום ההשתתפות הראשון וחזור ביום ההשתתפות האחרון.

export type TravelDay = { day: string; comps: string[]; sessions: string[]; lodged: boolean; out: boolean; back: boolean };
type Comp = { name: string; date: Date; endDate?: Date | null; sessions: unknown };
type Reg = { sessions: string[]; lodging: boolean; lodgingNights: string[] };

const DAY_MS = 86_400_000;
export const nextDay = (day: string) => iso(new Date(Date.parse(day + 'T12:00:00Z') + DAY_MS));

const WHOLE = { sessions: [], lodging: false, lodgingNights: [] };

// באילו ימים ובאילו הצגות השופט/ת משתתף/ת בתחרות אחת
function participation(comp: Comp, reg: Reg) {
  const notes: string[] = [];
  const first = iso(comp.date);
  const multiDay = !!comp.endDate && iso(comp.endDate) > first;
  const byDay = new Map<string, string[]>();
  const all = sessionsOf(comp.sessions);
  if (!all.length) {
    const last = multiDay ? iso(comp.endDate!) : first;
    for (let d = first; d <= last; d = nextDay(d)) byDay.set(d, ['כל התחרות']);
    if (multiDay) notes.push(`${comp.name}: התחרות לא חולקה להצגות, חושב לפי כל ימי התחרות`);
  } else {
    const mine = all.filter((s) => regCovers(reg.sessions, s.id));
    if (mine.some((s) => !sessionDay(s)) && (multiDay || all.some((s) => (sessionDay(s) ?? first) !== first)))
      notes.push(`${comp.name}: יש הצגה בלי תאריך, חושבה ביום הראשון של התחרות`);
    for (const s of mine) {
      const d = sessionDay(s) ?? first;
      byDay.set(d, [...(byDay.get(d) ?? []), s.label]);
    }
  }
  return { byDay, notes };
}

export const competitionDayList = (comp: Comp) => [...participation(comp, WHOLE).byDay.keys()].sort();

// כל ההרשמות של שופט/ת אחד/ת באותה בריכה, ביחד: שתי תחרויות באותו יום ובאותה בריכה הן נסיעה אחת
export function travelDays(entries: { comp: Comp; reg: Reg }[]): { days: TravelDay[]; notes: string[] } {
  const notes: string[] = [];
  const merged = new Map<string, { comp: string; sessions: string[] }[]>();
  const nights = new Set<string>(); // לילות הלינה עצמם, לעמודת הלינה בדוח
  const away = new Set<string>(); // לילות שאין אחריהם או לפניהם נסיעה הביתה
  for (const { comp, reg } of entries) {
    const p = participation(comp, reg);
    notes.push(...p.notes);
    for (const [d, sessions] of p.byDay) merged.set(d, [...(merged.get(d) ?? []), { comp: comp.name, sessions }]);
    if (!reg.lodging) continue;
    const ds = [...p.byDay.keys()].sort();
    const between: string[] = [];
    for (let d = ds[0]; d && d < ds[ds.length - 1]; d = nextDay(d)) between.push(d);
    between.forEach((n) => away.add(n));
    if (reg.lodgingNights.length) for (const n of reg.lodgingNights) { nights.add(n); away.add(n); }
    else {
      // לינה שסומנה בלי פירוט לילות = כל הלילות שבין ימי ההשתתפות בתחרות
      between.forEach((n) => nights.add(n));
      notes.push(`${comp.name}: לא פורטו לילות לינה, חושב כלינה בכל הלילות בין ימי ההשתתפות`);
    }
  }

  const days = [...merged.keys()].sort();
  const stayed = (a: string, b: string) => {
    for (let d = a; d < b; d = nextDay(d)) if (!away.has(d)) return false;
    return true;
  };
  return {
    days: days.map((day, i) => {
      const parts = merged.get(day)!;
      return {
        day,
        comps: parts.map((p) => p.comp),
        sessions: parts.map((p) => (parts.length > 1 ? `${p.comp}: ` : '') + p.sessions.join(', ')),
        lodged: nights.has(day),
        out: i === 0 || !stayed(days[i - 1], day),
        back: i === days.length - 1 || !stayed(day, days[i + 1]),
      };
    }),
    notes,
  };
}
