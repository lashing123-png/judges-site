'use server';

import { randomBytes } from 'crypto';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { assertManage } from '@/lib/authz';
import { audit } from '@/lib/audit';
import { run, UserError, type ActionResult } from '@/lib/action';
import { competitionPassed, sessionsOf } from '@/lib/utils';
import { remapSessionIds } from '@/lib/isrSessions';
import { readSignupChoices, samePhone, signupLinkActive } from '@/lib/signup';
import { confirmSignup } from '@/lib/signupMail';

const MAX_PENDING = 300; // לכל תחרות, נגד הצפה של הקישור הפתוח
const str = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? '').trim().slice(0, max);

function refresh(competitionId: string) {
  revalidatePath(`/competitions/${competitionId}`);
  revalidatePath(`/head/${competitionId}`);
}

// הרשמה דרך הקישור, בלי התחברות. מייל + טלפון שתואמים לשופט/ת פעיל/ה: הרשמה ישירה.
// כל השאר נכנס לרשימת המתנה, ומי שמנהל/ת את התחרות מאשר/ת. לא מחזירים פרטים על שופטים או על הרשמות קיימות.
export async function joinByLink(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    if (str(fd, 'website')) return 'ההרשמה נשלחה.'; // מלכודת לבוטים
    const token = str(fd, 'token');
    const comp = token ? await prisma.competition.findUnique({ where: { signupToken: token } }) : null;
    if (!comp || !signupLinkActive(comp)) throw new UserError('ההרשמה דרך הקישור הזה סגורה. יש לפנות למארגני התחרות.');

    const firstName = str(fd, 'firstName', 60);
    const lastName = str(fd, 'lastName', 60);
    const email = str(fd, 'email').toLowerCase();
    const phone = str(fd, 'phone', 40);
    if (!firstName || !lastName) throw new UserError('יש להזין שם פרטי ושם משפחה');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new UserError('כתובת מייל לא תקינה');
    if (!samePhone(phone, phone)) throw new UserError('מספר טלפון לא תקין');
    const choices = readSignupChoices(comp, fd);
    const competitionId = comp.id;

    const judge = await prisma.user.findUnique({ where: { email } });
    if (judge?.status === 'ACTIVE' && samePhone(judge.phone, phone)) {
      const before = await prisma.registration.findUnique({ where: { competitionId_judgeId: { competitionId, judgeId: judge.id } } });
      await prisma.$transaction([
        prisma.registration.upsert({
          where: { competitionId_judgeId: { competitionId, judgeId: judge.id } },
          update: choices,
          create: { competitionId, judgeId: judge.id, viaLink: true, ...choices },
        }),
        prisma.pendingSignup.deleteMany({ where: { competitionId, email } }),
      ]);
      refresh(competitionId);
      const mailed = confirmSignup(judge, comp, choices, before);
      return (before ? 'ההרשמה עודכנה.' : 'נרשמת לתחרות בהצלחה.') + (mailed ? ' אישור יישלח אליך במייל.' : '') + ' לעדכון ההצגות או הלינה אפשר למלא את הטופס שוב עם אותם מייל וטלפון.';
    }

    const key = { competitionId_email: { competitionId, email } };
    if (!(await prisma.pendingSignup.findUnique({ where: key })) && (await prisma.pendingSignup.count({ where: { competitionId } })) >= MAX_PENDING)
      throw new UserError('לא ניתן לקבל כרגע הרשמות נוספות דרך הקישור. יש לפנות למארגני התחרות.');
    const data = { firstName, lastName, phone, ...choices };
    await prisma.pendingSignup.upsert({ where: key, update: data, create: { competitionId, email, ...data } });
    refresh(competitionId);
    return 'הבקשה התקבלה וממתינה לאישור, כי לא זיהינו את המייל והטלפון יחד. אם הוקלדו בטעות, אפשר לתקן ולשלוח שוב.';
  });
}

// פתיחה/סגירה של הקישור. הכתובת נשמרת, כך שפתיחה מחדש מפעילה את אותו קישור שכבר נשלח
export async function setSignupOpen(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const id = str(fd, 'competitionId');
    const open = fd.get('open') === '1';
    const me = await assertManage(id);
    const c = await prisma.competition.findUnique({ where: { id } });
    if (!c) throw new UserError('התחרות לא נמצאה');
    if (open && (c.archivedAt || competitionPassed(c.date))) throw new UserError('התחרות כבר התקיימה, הרישום סגור');
    await prisma.competition.update({
      where: { id },
      data: { signupOpen: open, ...(open && !c.signupToken ? { signupToken: randomBytes(12).toString('base64url') } : {}) },
    });
    await audit(me.id, open ? 'פתיחת קישור הרשמה' : 'סגירת קישור הרשמה', c.name);
    refresh(id);
    return open ? 'קישור ההרשמה פתוח' : 'קישור ההרשמה נסגר';
  });
}

// אישור בקשה מרשימת ההמתנה: מי שמנהל/ת את התחרות בוחר/ת לאיזה שופט/ת היא שייכת
export async function approveSignup(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const competitionId = str(fd, 'competitionId');
    const me = await assertManage(competitionId);
    const pending = await prisma.pendingSignup.findFirst({ where: { id: str(fd, 'signupId'), competitionId }, include: { competition: true } });
    if (!pending) throw new UserError('הבקשה כבר טופלה');
    const judge = await prisma.user.findFirst({ where: { id: str(fd, 'judgeId'), status: 'ACTIVE' } });
    if (!judge) throw new UserError('יש לבחור שופט/ת');
    const current = sessionsOf(pending.competition.sessions);
    const sessions = remapSessionIds(pending.sessions, current); // ההצגות יכלו להשתנות בסנכרון מאז הבקשה
    if (pending.sessions.length && current.length && !sessions.length)
      throw new UserError('ההצגות שנבחרו בבקשה כבר לא קיימות. אפשר להוסיף את השופט/ת ידנית ולדחות את הבקשה.');
    const data = { sessions, lodging: pending.lodging, lodgingNights: pending.lodgingNights };
    const before = await prisma.registration.findUnique({ where: { competitionId_judgeId: { competitionId, judgeId: judge.id } } });
    await prisma.$transaction([
      prisma.registration.upsert({
        where: { competitionId_judgeId: { competitionId, judgeId: judge.id } },
        update: data,
        create: { competitionId, judgeId: judge.id, viaLink: true, ...data },
      }),
      prisma.pendingSignup.deleteMany({ where: { id: pending.id } }),
    ]);
    await audit(me.id, 'אישור הרשמה מקישור', `${judge.firstName} ${judge.lastName}, ${pending.competition.name}`);
    refresh(competitionId);
    return confirmSignup(judge, pending.competition, data, before) ? 'ההרשמה אושרה, ואישור יישלח לשופט/ת במייל' : 'ההרשמה אושרה';
  });
}

export async function rejectSignup(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const competitionId = str(fd, 'competitionId');
    await assertManage(competitionId);
    await prisma.pendingSignup.deleteMany({ where: { id: str(fd, 'signupId'), competitionId } });
    refresh(competitionId);
    return 'הבקשה נמחקה';
  });
}
