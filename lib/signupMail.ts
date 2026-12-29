import { after } from 'next/server';
import type { Competition } from '@prisma/client';
import { fmtDate } from '@/components/DateText';
import { audit } from './audit';
import { hasMail } from './email';
import { mailReady, sendMail } from './mail';
import { signupLinkActive } from './signup';
import { lodgingLabel, lodgingOffered, regSessionsLabel, sessionsOf } from './utils';

type Judge = { firstName: string; lastName: string; email: string };
type Choices = { sessions: string[]; lodging: boolean; lodgingNights: string[] };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function signupMail(judge: Judge, comp: Competition, r: Choices, updated: boolean) {
  const all = sessionsOf(comp.sessions);
  const rows = [
    ['תחרות', comp.name],
    ['תאריך', fmtDate(comp.date, comp.endDate)],
    ['מקום', comp.location],
    ['הצגות', regSessionsLabel(r.sessions, all)],
    ['לינה', lodgingOffered(comp) ? lodgingLabel(r) : ''],
  ].filter(([, v]) => v);
  const intro = updated ? 'ההרשמה שלך לשיפוט בתחרות עודכנה.' : 'ההרשמה שלך לשיפוט בתחרות התקבלה.';
  // ב-Vercel הכתובת הקבועה של האתר מגיעה מהמערכת, ובפיתוח מ-NEXTAUTH_URL
  const live = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const base = live ? `https://${live}` : process.env.NEXTAUTH_URL?.replace(/\/$/, '');
  const link = base && signupLinkActive(comp) ? `${base}/join/${comp.signupToken}` : '';
  const change = 'לשינוי ההצגות או הלינה אפשר למלא שוב את טופס ההרשמה, עם אותם מייל וטלפון';
  return {
    to: { name: `${judge.firstName} ${judge.lastName}`, address: judge.email }, // כאובייקט: הכתובת לא עוברת פענוח חופשי
    subject: `${updated ? 'עדכון הרשמה' : 'אישור הרשמה'}: ${comp.name}`,
    text: [`שלום ${judge.firstName},`, intro, '', ...rows.map(([k, v]) => `${k}: ${v}`), '', link && `${change}: ${link}`, 'שופטי השחייה בישראל'].filter((l, i, a) => l || a[i - 1]).join('\n'),
    html: `<div dir="rtl" lang="he" style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#122629;max-width:560px">
<p>שלום ${esc(judge.firstName)},<br>${intro}</p>
<table dir="rtl" cellpadding="8" style="border-collapse:collapse;width:100%">${rows
      .map(([k, v]) => `<tr><td style="border-bottom:1px solid #D8DED9;color:#4B6166;white-space:nowrap;vertical-align:top">${k}</td><td style="border-bottom:1px solid #D8DED9;font-weight:bold">${k === 'תאריך' ? `<span dir="ltr">${v}</span>` : esc(v)}</td></tr>`)
      .join('')}</table>
${link ? `<p>${change}: <a href="${esc(link)}">לטופס ההרשמה</a></p>` : ''}
<p style="color:#4B6166">שופטי השחייה בישראל</p>
</div>`,
  };
}

const same = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

// אישור הרשמה לשופט/ת, אחרי שהתשובה כבר נשלחה לדפדפן: תקלה במייל לא פוגעת בהרשמה, ונרשמת ביומן הפעולות.
// שולחים רק לכתובת שבכרטיס השופט/ת, ורק כשמשהו השתנה, כדי שאי אפשר יהיה להציף דרך הקישור הפתוח.
// מחזיר true אם נשלח מייל
export function confirmSignup(judge: Judge, comp: Competition, choices: Choices, before: Choices | null) {
  if (!mailReady() || !hasMail(judge.email)) return false;
  if (before && before.lodging === choices.lodging && same(before.sessions, choices.sessions) && same(before.lodgingNights, choices.lodgingNights)) return false;
  after(async () => {
    try {
      await sendMail(signupMail(judge, comp, choices, !!before));
    } catch (e) {
      console.error('signup mail failed', e);
      await audit(null, 'שליחת אישור הרשמה במייל נכשלה', `${judge.firstName} ${judge.lastName}, ${comp.name}`);
    }
  });
  return true;
}
