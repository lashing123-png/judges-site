export type Session = { id: string; label: string; datetime?: string };

export const iso = (d: Date) => d.toISOString().slice(0, 10);
export const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`;

// סדר שופטים באתר: לפי א-ב של השם הפרטי, ואז שם משפחה
const nameCollator = new Intl.Collator('he', { sensitivity: 'base', numeric: true });
export const compareNames = (a: { firstName: string; lastName: string }, b: { firstName: string; lastName: string }) =>
  nameCollator.compare(a.firstName, b.firstName) || nameCollator.compare(a.lastName, b.lastName);
export const sortByName = <T extends { firstName: string; lastName: string }>(list: T[]) => [...list].sort(compareNames);
export const sortByJudgeName = <T extends { judge: { firstName: string; lastName: string } }>(list: T[]) =>
  [...list].sort((a, b) => compareNames(a.judge, b.judge));
export const USER_NAME_ORDER = [{ firstName: 'asc' as const }, { lastName: 'asc' as const }];

export const sessionsOf =(j: unknown): Session[] => (Array.isArray(j) ? (j as Session[]) : []);
export const newSessionId = () => 's_' + Math.random().toString(36).slice(2, 8);

// תחרות שלא חולקה להצגות מקבלת מפת בריכה אחת לכל התחרות; השיבוצים בה נשמרים עם המזהה הזה במקום מזהה הצגה
export const WHOLE_COMPETITION: Session = { id: 'all', label: 'כל התחרות', datetime: '' };
export const mapSessionsOf = (j: unknown): Session[] => {
  const s = sessionsOf(j);
  return s.length ? s : [WHOLE_COMPETITION];
};

// תחרות נחשבת חתומה כשנחתם הדוח של כל התחרות, או כשנחתמו כל ההצגות שלה
export function signState(sessionsJson: unknown, signatures: { sessionId: string }[]) {
  const has = new Set(signatures.map((x) => x.sessionId));
  const sessions = sessionsOf(sessionsJson);
  const done = sessions.filter((s) => has.has(s.id)).length;
  return { signed: has.has(WHOLE_COMPETITION.id) || (sessions.length > 0 && done === sessions.length), done, total: sessions.length };
}

// הרשמה בלי הצגות מסומנות = זמינות לכל התחרות (למשל תחרות מאתר האיגוד שעוד לא חולקה להצגות)
export const regCovers = (regSessions: string[], sessionId: string) =>
  sessionId === WHOLE_COMPETITION.id || regSessions.length === 0 || regSessions.includes(sessionId);
export const regSessionsLabel = (regSessions: string[], sessions: Session[]) =>
  regSessions.length === 0
    ? 'כל התחרות'
    : regSessions.map((id) => sessions.find((s) => s.id === id)?.label).filter(Boolean).join(', ');

export const regStatusLabel = (r: { noShow: boolean; walkIn: boolean; viaLink: boolean }) =>
  r.noShow ? 'לא הגיע/ה' : r.walkIn ? 'הצטרפ/ה במקום' : r.viaLink ? 'נרשם/ה בקישור' : 'נרשם/ה מראש';

// יום ההצגה: ממזהה ההצגה מהאיגוד (isr-YYYYMMDD) או מהתאריך שלה
export function sessionDay(s: { id: string; datetime?: string }) {
  const m = s.id.match(/^isr-(\d{4})(\d{2})(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return s.datetime && /^\d{4}-\d{2}-\d{2}/.test(s.datetime) ? s.datetime.slice(0, 10) : null;
}

// ימי התחרות: מטווח התאריכים (endDate) או מההצגות (מזהה isr-YYYYMMDD או תאריך ההצגה)
type CompDates = { date: Date; endDate?: Date | null; sessions: unknown };
function competitionDaySet(comp: CompDates) {
  const days = new Set<string>([iso(comp.date)]);
  if (comp.endDate) days.add(iso(comp.endDate));
  for (const s of sessionsOf(comp.sessions)) {
    const m = s.id.match(/^isr-(\d{4})(\d{2})(\d{2})/);
    if (m) days.add(`${m[1]}-${m[2]}-${m[3]}`);
    else if (s.datetime && /^\d{4}-\d{2}-\d{2}/.test(s.datetime)) days.add(s.datetime.slice(0, 10));
  }
  return days;
}
export const competitionDays = (comp: CompDates) => competitionDaySet(comp).size;

// "יש צורך בלינה" רלוונטי רק לתחרות של יומיים ומעלה בוינגייט
export const lodgingOffered = (comp: { date: Date; endDate?: Date | null; sessions: unknown; location: string }) =>
  /וינגייט|wingate/i.test(comp.location) && competitionDays(comp) >= 2;

// הלילות שאפשר לבקש בהם לינה: מהערב שלפני היום הראשון ועד הלילה שלפני היום האחרון. id = תאריך הערב
const DAY_MS = 86_400_000;
const WEEKDAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'שבת'];
const dayMonth = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
const dayName = (day: string) => {
  const w = WEEKDAYS[new Date(day + 'T12:00:00Z').getUTCDay()];
  return `${w === 'שבת' ? w : `יום ${w}`} ${dayMonth(day)}`;
};
// סינון דוח השופט הראשי לפי יום ולפי הצגה. הצגה בלי תאריך שייכת ליום הראשון.
// בחירת הצגה קובעת גם את היום שלה; ערך שלא קיים בתחרות = בלי סינון.
export function sessionFilter(comp: CompDates, want: { day?: string | null; session?: string | null }) {
  const all = sessionsOf(comp.sessions).map((s) => ({ ...s, day: sessionDay(s) ?? iso(comp.date) }));
  const days = [...new Set(all.map((s) => s.day))].sort().map((id) => ({ id, label: dayName(id) }));
  const session = all.find((s) => s.id === want.session) ?? null;
  const day = days.find((d) => d.id === (session?.day ?? want.day)) ?? null;
  const inDay = all.filter((s) => !day || s.day === day.id);
  return { days, day, session, inDay, sessions: session ? [session] : all.length ? inDay : mapSessionsOf(comp.sessions) };
}

export function lodgingNights(comp: CompDates): { id: string; label: string }[] {
  const days = [...competitionDaySet(comp)].sort();
  const last = Date.parse(days[days.length - 1] + 'T12:00:00Z');
  const out: { id: string; label: string }[] = [];
  for (let t = Date.parse(days[0] + 'T12:00:00Z') - DAY_MS; t < last; t += DAY_MS) {
    const id = iso(new Date(t));
    out.push({ id, label: `${dayName(id)} עד ${dayName(iso(new Date(t + DAY_MS)))}${out.length ? '' : ' (הלילה שלפני התחרות)'}` });
  }
  return out;
}

// לתצוגה בטבלאות ובדוחות, לפי תאריך הערב: "2 לילות: 22/12, 23/12"
export function lodgingLabel(r: { lodging: boolean; lodgingNights: string[] }, none = 'לא') {
  if (!r.lodging) return none;
  const n = [...r.lodgingNights].sort();
  if (!n.length) return 'כן';
  return `${n.length === 1 ? 'לילה אחד' : `${n.length} לילות`}: ${n.map(dayMonth).join(', ')}`;
}

// התחרות הסתיימה: גם היום האחרון שלה כבר עבר (שעון ישראל). משמש לניקוי תחרויות שהתקיימו
export const competitionEnded = (comp: { date: Date; endDate?: Date | null }, now = new Date()) =>
  competitionPassed(comp.endDate && comp.endDate > comp.date ? comp.endDate : comp.date, now);

// התחרות כבר עברה (לפי יום, שעון ישראל): הרישום העצמי נסגר
export function competitionPassed(date: Date, now = new Date()) {
  const today = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }); // YYYY-MM-DD
  return iso(date) < today;
}

export function seasonOf(d: Date) {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  return m >= 9 ? `${y}/${y + 1}` : `${y - 1}/${y}`;
}

export function fmtDateTime(s?: string) {
  if (!s) return '';
  const d = new Date(s);
  return isNaN(d.getTime()) ? s : d.toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' });
}

// מונע קישורי javascript: וכד' בשדות URL שמוצגים כ-href
export function safeUrl(s: string) {
  const v = s.trim();
  if (!v) return '';
  if (!/^https?:\/\//i.test(v)) throw new Error('קישור חייב להתחיל ב-http:// או https://');
  return v;
}
