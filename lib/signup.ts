import { UserError } from './action';
import { competitionPassed, lodgingNights, lodgingOffered, sessionsOf } from './utils';

type Comp = { date: Date; endDate?: Date | null; sessions: unknown; location: string };

// הצגות ולינה מטופס ההרשמה לתחרות (באתר ובקישור ההרשמה), אחרי בדיקה מול מה שהתחרות מציעה בפועל
export function readSignupChoices(comp: Comp, fd: FormData) {
  const valid = sessionsOf(comp.sessions).map((s) => s.id);
  const sessions = fd.getAll('sessions').map(String).filter((s) => valid.includes(s));
  // תחרות בלי הצגות מוגדרות: רישום לכל התחרות (רשימת הצגות ריקה)
  if (valid.length && !sessions.length) throw new UserError('יש לבחור לפחות הצגה אחת');
  const lodging = lodgingOffered(comp) && fd.get('lodging') === 'on';
  const picked = fd.getAll('lodgingNights').map(String);
  const nights = lodging ? lodgingNights(comp).map((n) => n.id).filter((n) => picked.includes(n)) : [];
  if (lodging && !nights.length) throw new UserError('ביקשת לינה: יש לבחור לפחות לילה אחד');
  return { sessions, lodging, lodgingNights: nights };
}

// טלפון להשוואה: ספרות בלבד, בלי קידומת 972 ובלי 0 מוביל ("+972-50-1234567" = "050-1234567")
export const phoneKey = (s: string) => s.replace(/\D/g, '').replace(/^(00)?972/, '').replace(/^0+/, '');
// מספר לקישור וואטסאפ (wa.me). ריק אם זה לא נייד ישראלי
export const waNumber = (s: string) => (/^5\d{8}$/.test(phoneKey(s)) ? `972${phoneKey(s)}` : '');
export const samePhone = (a: string, b: string) => phoneKey(a).length >= 8 && phoneKey(a) === phoneKey(b);

export const signupLinkActive = (c: { signupOpen: boolean; signupToken: string | null; archivedAt: Date | null; date: Date }) =>
  c.signupOpen && !!c.signupToken && !c.archivedAt && !competitionPassed(c.date);
