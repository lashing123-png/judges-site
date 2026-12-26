'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { assertAdmin, assertManage, assertUser } from '@/lib/authz';
import { audit } from '@/lib/audit';
import { run, UserError, type ActionResult } from '@/lib/action';
import { CLUBS } from '@/lib/clubs';
import { isOffMap, newOffMapId, normalizeRole, ROLE_OPTIONS, VOLUNTEER_ID } from '@/lib/constants';
import { competitionDays, mapSessionsOf, regCovers, sessionsOf } from '@/lib/utils';
import { layoutForCompetition } from '@/lib/layouts';
import type { Position } from '@/lib/poolLayout';

const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const refresh = (competitionId: string) => revalidatePath(`/head/${competitionId}`);

// כל הפעולות כאן דורשות: אדמין, או שופט/ת ראשי/ת של אותה תחרות (assertManage). סימון לינה: אדמין בלבד

export async function addWalkIn(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const competitionId = str(fd, 'competitionId');
    const judgeId = str(fd, 'judgeId');
    await assertManage(competitionId);
    const comp = await prisma.competition.findUnique({ where: { id: competitionId } });
    if (!comp) throw new UserError('התחרות לא נמצאה');
    const valid = sessionsOf(comp.sessions).map((s) => s.id);
    const sessions = fd.getAll('sessions').map(String).filter((s) => valid.includes(s));
    if (!judgeId) throw new UserError('יש לבחור שופט/ת');
    // תחרות בלי הצגות: הוספה לכל התחרות (רשימת הצגות ריקה)
    if (valid.length && !sessions.length) throw new UserError('יש לבחור לפחות הצגה אחת');
    const judge = await prisma.user.findFirst({ where: { id: judgeId, status: 'ACTIVE' } });
    if (!judge) throw new UserError('השופט/ת לא נמצא/ה');

    const ex = await prisma.registration.findUnique({ where: { competitionId_judgeId: { competitionId, judgeId } } });
    if (ex)
      await prisma.registration.update({
        where: { id: ex.id },
        // רשום/ה כבר לכל התחרות (רשימה ריקה) נשאר/ת כך; אחרת מוסיפים את ההצגות החדשות
        data: { sessions: ex.sessions.length === 0 ? [] : Array.from(new Set([...ex.sessions, ...sessions])), noShow: false },
      });
    else await prisma.registration.create({ data: { competitionId, judgeId, sessions, walkIn: true } });
    refresh(competitionId);
    return 'השופט/ת נוסף/ה לתחרות';
  });
}

// סימון "תחרות ליגה", כדי להבחין בין סוגי התחרויות ברשימות ובדוחות
export async function toggleLeague(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const competitionId = str(fd, 'competitionId');
    await assertManage(competitionId);
    const comp = await prisma.competition.findUnique({ where: { id: competitionId }, select: { isLeague: true } });
    if (!comp) throw new UserError('התחרות לא נמצאה');
    await prisma.competition.update({ where: { id: competitionId }, data: { isLeague: !comp.isLeague } });
    refresh(competitionId);
    revalidatePath('/competitions');
    revalidatePath(`/competitions/${competitionId}`);
    revalidatePath('/head');
    revalidatePath('/admin/competitions');
    return comp.isLeague ? 'הסימון "תחרות ליגה" הוסר' : 'התחרות סומנה כתחרות ליגה';
  });
}

// מי קיבל/ה לינה בפועל. קובע את החזר הנסיעות, ולכן אדמינים בלבד, וגם אחרי שהתחרות הסתיימה.
// מי שכבר ביקש/ה לינה בהרשמה נשאר/ת עם הלילות שבחר/ה; הסרת הסימון מוחקת גם אותם
export async function setLodging(input: { competitionId: string; add: string[]; remove: string[] }): Promise<ActionResult> {
  return run(async () => {
    const admin = await assertAdmin();
    const competitionId = String(input?.competitionId ?? '');
    const ids = (v: unknown) => (Array.isArray(v) ? v.map(String).slice(0, 2000) : []);
    const add = ids(input?.add);
    const remove = ids(input?.remove).filter((id) => !add.includes(id));
    if (!add.length && !remove.length) throw new UserError('לא נבחרו שינויים');
    const comp = await prisma.competition.findUnique({ where: { id: competitionId } });
    if (!comp) throw new UserError('התחרות לא נמצאה');
    if (add.length && competitionDays(comp) < 2) throw new UserError('לינה רלוונטית רק לתחרות של יומיים ומעלה');
    const [a, b] = await prisma.$transaction([
      prisma.registration.updateMany({ where: { competitionId, judgeId: { in: add }, lodging: false }, data: { lodging: true, lodgingNights: [] } }),
      prisma.registration.updateMany({ where: { competitionId, judgeId: { in: remove }, lodging: true }, data: { lodging: false, lodgingNights: [] } }),
    ]);
    await audit(admin.id, 'עדכון לינות בתחרות', `${comp.name}: סומנו ${a.count}, הוסרו ${b.count}`);
    refresh(competitionId);
    revalidatePath(`/competitions/${competitionId}`);
    revalidatePath('/reports');
    revalidatePath('/reports/travel');
    return 'הלינות נשמרו. בדוח החזר נסיעות חדש הסכומים יחושבו לפיהן';
  });
}

export async function toggleNoShow(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const competitionId = str(fd, 'competitionId');
    const judgeId = str(fd, 'judgeId');
    await assertManage(competitionId);
    const reg = await prisma.registration.findUnique({ where: { competitionId_judgeId: { competitionId, judgeId } } });
    if (!reg) throw new UserError('ההרשמה לא נמצאה');
    await prisma.registration.update({ where: { id: reg.id }, data: { noShow: !reg.noShow } });
    refresh(competitionId);
    return reg.noShow ? 'סומן/ה כהגיע/ה' : 'סומן/ה כלא הגיע/ה';
  });
}

// הסרת שופט/ת מהצגה אחת בלבד: שאר ההצגות והשיבוצים בהן נשארים.
// ההרשמה כולה נמחקת רק כשלא נשארה אף הצגה (רשימה ריקה פירושה "כל התחרות", ולכן אסור להשאיר אותה ריקה)
export async function removeFromSession(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const competitionId = str(fd, 'competitionId');
    const judgeId = str(fd, 'judgeId');
    const sessionId = str(fd, 'sessionId');
    await assertManage(competitionId);
    const comp = await prisma.competition.findUnique({ where: { id: competitionId }, select: { sessions: true } });
    if (!comp) throw new UserError('התחרות לא נמצאה');
    if (!mapSessionsOf(comp.sessions).some((s) => s.id === sessionId)) throw new UserError('ההצגה לא נמצאה');
    const reg = await prisma.registration.findUnique({ where: { competitionId_judgeId: { competitionId, judgeId } } });
    if (!reg || !regCovers(reg.sessions, sessionId)) throw new UserError('השופט/ת כבר לא רשום/ה להצגה זו');
    const left = sessionsOf(comp.sessions).map((s) => s.id).filter((id) => id !== sessionId && regCovers(reg.sessions, id));
    // התנאי על sessions מונע דריסה של שינוי שנעשה באותו רגע: בלי התאמה שתי הפעולות מתבטלות יחד
    const where = { id: reg.id, sessions: { equals: reg.sessions } };
    try {
      await prisma.$transaction([
        left.length ? prisma.registration.update({ where, data: { sessions: left } }) : prisma.registration.delete({ where }),
        prisma.assignment.deleteMany({ where: { competitionId, judgeId, sessionId } }),
      ]);
    } catch (e) {
      if ((e as { code?: string }).code === 'P2025') throw new UserError('ההרשמה השתנתה בינתיים. יש לרענן ולנסות שוב');
      throw e;
    }
    refresh(competitionId);
    return left.length ? 'השופט/ת הוסר/ה מההצגה' : 'השופט/ת הוסר/ה מהתחרות';
  });
}

// ניקוי כל השיבוצים במפה של הצגה אחת (ההרשמות והנוכחות לא משתנות)
export async function clearSessionAssignments(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const competitionId = str(fd, 'competitionId');
    const sessionId = str(fd, 'sessionId');
    await assertManage(competitionId);
    const { count } = await prisma.assignment.deleteMany({ where: { competitionId, sessionId } });
    refresh(competitionId);
    return count ? `${count} שיבוצים נוקו מההצגה` : 'אין שיבוצים בהצגה זו';
  });
}

// בחירת מפת הבריכה של התחרות (5/6/7/8/10 מסלולים). שיבוצים קיימים נשארים בעמדות המקבילות;
// אם יש שיבוץ בעמדה שלא קיימת במפה החדשה, לא מחליפים ולא מוחקים אותו.
export async function setCompetitionLayout(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const competitionId = str(fd, 'competitionId');
    await assertManage(competitionId);
    const layout = await prisma.poolLayout.findUnique({ where: { id: str(fd, 'poolLayoutId') } });
    if (!layout) throw new UserError('מפת הבריכה לא נמצאה');
    const labels = new Map((layout.positions as unknown as Position[]).map((p) => [p.id, p.label]));
    // תפקידים שלא במפה לא תלויים בה ונשארים כמו שהם
    const assigns = (await prisma.assignment.findMany({ where: { competitionId } })).filter((a) => !isOffMap(a.positionId));
    const lost = [...new Set(assigns.filter((a) => !labels.has(a.positionId)).map((a) => a.positionLabel))];
    if (lost.length) throw new UserError(`במפה שנבחרה אין עמדות שכבר שובצו בהן שופטים: ${lost.join(', ')}. יש לפנות אותן ואז להחליף מפה.`);
    await prisma.$transaction([
      prisma.competition.update({ where: { id: competitionId }, data: { poolLayoutId: layout.id } }),
      ...assigns
        .filter((a) => labels.get(a.positionId) !== a.positionLabel)
        .map((a) => prisma.assignment.update({ where: { id: a.id }, data: { positionLabel: labels.get(a.positionId)! } })),
    ]);
    refresh(competitionId);
    return `המפה הוחלפה: ${layout.name}`;
  });
}

// האגודה של המתנדב מהקהל: ריק, או אחת מהרשימה
function readClub(club: unknown) {
  const c = String(club ?? '');
  if (c && !CLUBS.includes(c)) throw new UserError('האגודה לא נמצאה ברשימה');
  return c;
}

// תפקיד בהצגה שאין לו עמדה במפה: שם חופשי, עם שופט/ת נוכח/ת או מתנדב מהקהל
export async function addOffMapRole(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const competitionId = str(fd, 'competitionId');
    const sessionId = str(fd, 'sessionId');
    const me = await assertManage(competitionId);
    const label = str(fd, 'label').replace(/\s+/g, ' ');
    const chosen = str(fd, 'judgeId');
    if (!label) throw new UserError('יש להזין שם תפקיד');
    if (label.length > 60) throw new UserError('שם התפקיד ארוך מדי');
    if (!chosen) throw new UserError('יש לבחור שופט/ת');
    const comp = await prisma.competition.findUnique({ where: { id: competitionId } });
    if (!comp) throw new UserError('התחרות לא נמצאה');
    if (!mapSessionsOf(comp.sessions).some((s) => s.id === sessionId)) throw new UserError('ההצגה לא נמצאה');
    const judgeId = chosen === VOLUNTEER_ID ? null : chosen;
    const volunteerClub = judgeId ? '' : readClub(str(fd, 'volunteerClub'));
    if (judgeId) {
      const reg = await prisma.registration.findUnique({ where: { competitionId_judgeId: { competitionId, judgeId } } });
      if (!reg || !regCovers(reg.sessions, sessionId) || reg.noShow) throw new UserError('השופט/ת אינו/ה רשום/ה ונוכח/ת בהצגה זו');
      if (await prisma.assignment.count({ where: { competitionId, sessionId, judgeId, positionLabel: label } })) throw new UserError('השופט/ת כבר משובץ/ת לתפקיד הזה בהצגה');
    }
    // שם שזהה לתפקיד מוכר נשמר כתפקיד הזה, כדי שייספר בעמודה שלו בדוחות
    await prisma.assignment.create({
      data: { competitionId, sessionId, positionId: newOffMapId(), positionLabel: label, role: normalizeRole(label), judgeId, volunteerClub, assignedById: me.id },
    });
    refresh(competitionId);
    return 'התפקיד נוסף';
  });
}

export async function removeOffMapRole(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const competitionId = str(fd, 'competitionId');
    const positionId = str(fd, 'positionId');
    await assertManage(competitionId);
    if (!isOffMap(positionId)) throw new UserError('התפקיד לא נמצא');
    await prisma.assignment.deleteMany({ where: { competitionId, sessionId: str(fd, 'sessionId'), positionId } });
    refresh(competitionId);
    return 'התפקיד הוסר';
  });
}

export async function addNote(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const competitionId = str(fd, 'competitionId');
    const me = await assertManage(competitionId);
    const text = str(fd, 'text');
    if (!text) throw new UserError('יש להזין טקסט');
    if (text.length > 2000) throw new UserError('ההערה ארוכה מדי');
    await prisma.note.create({ data: { competitionId, authorId: me.id, text } });
    refresh(competitionId);
    return 'ההערה נוספה';
  });
}

export async function assignPosition(input: {
  competitionId: string;
  sessionId: string;
  positionId: string;
  judgeId: string | null;
  volunteer?: boolean; // מתנדב מהקהל: העמדה מאוישת בלי שופט/ת
  volunteerClub?: string;
  role: string;
  extra?: string[]; // עמדות פנויות נוספות לאותו/ה שופט/ת, כל אחת בתפקיד הרגיל שלה
}): Promise<ActionResult> {
  return run(async () => {
    const { competitionId, sessionId, positionId, role } = input;
    const volunteer = input.volunteer === true;
    const judgeId = volunteer ? null : input.judgeId;
    const volunteerClub = volunteer ? readClub(input.volunteerClub) : '';
    await assertManage(competitionId);
    const me = await assertUser();
    const comp = await prisma.competition.findUnique({ where: { id: competitionId } });
    if (!comp) throw new UserError('התחרות לא נמצאה');
    if (!mapSessionsOf(comp.sessions).some((s) => s.id === sessionId)) throw new UserError('ההצגה לא נמצאה');
    const layout = await layoutForCompetition(comp.poolLayoutId);
    const pos = layout?.positions.find((p) => p.id === positionId);
    if (!pos) throw new UserError('העמדה לא נמצאה');

    if (!judgeId && !volunteer) {
      await prisma.assignment.deleteMany({ where: { competitionId, sessionId, positionId } });
      refresh(competitionId);
      return 'העמדה פונתה';
    }
    if (!ROLE_OPTIONS.includes(role)) throw new UserError('תפקיד לא תקין');
    if (judgeId) {
      const reg = await prisma.registration.findUnique({ where: { competitionId_judgeId: { competitionId, judgeId } } });
      if (!reg || !regCovers(reg.sessions, sessionId) || reg.noShow) throw new UserError('השופט/ת אינו/ה רשום/ה ונוכח/ת בהצגה זו');
    }

    const extraIds = new Set(judgeId && Array.isArray(input.extra) ? input.extra.map(String) : []);
    extraIds.delete(positionId);
    const extra = layout!.positions.filter((p) => extraIds.has(p.id));
    if (extra.length !== extraIds.size) throw new UserError('העמדה לא נמצאה');
    if (extra.length) {
      // לא דורסים עמדה שמישהו אחר כבר משובץ בה
      const taken = await prisma.assignment.findMany({ where: { competitionId, sessionId, positionId: { in: extra.map((p) => p.id) } } });
      const other = taken.filter((a) => a.judgeId !== judgeId);
      if (other.length) {
        refresh(competitionId);
        throw new UserError(`כבר אוישו בינתיים: ${other.map((a) => a.positionLabel).join(', ')}. השיבוץ לא נשמר`);
      }
    }

    await prisma.$transaction([
      prisma.assignment.upsert({
        where: { competitionId_sessionId_positionId: { competitionId, sessionId, positionId } },
        update: { judgeId, volunteerClub, role, positionLabel: pos.label, assignedById: me.id },
        create: { competitionId, sessionId, positionId, positionLabel: pos.label, role, judgeId, volunteerClub, assignedById: me.id },
      }),
      prisma.assignment.createMany({
        data: extra.map((p) => ({ competitionId, sessionId, positionId: p.id, positionLabel: p.label, role: p.defaultRole, judgeId, assignedById: me.id })),
        skipDuplicates: true,
      }),
    ]);
    refresh(competitionId);
    return 'השיבוץ נשמר';
  });
}

// שיבוץ מרשימת הנוכחות: הוספה והסרה של עמדות לשופט/ת אחד/ת בהצגה, הכול או כלום. לא דורס עמדה של מישהו אחר
export async function setJudgePositions(input: { competitionId: string; sessionId: string; judgeId: string; add: string[]; remove: string[] }): Promise<ActionResult> {
  return run(async () => {
    const [competitionId, sessionId, judgeId] = [input.competitionId, input.sessionId, input.judgeId].map(String);
    const me = await assertManage(competitionId);
    const ids = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map(String))];
    const add = ids(input.add);
    const remove = ids(input.remove);
    const comp = await prisma.competition.findUnique({ where: { id: competitionId } });
    if (!comp) throw new UserError('התחרות לא נמצאה');
    if (!mapSessionsOf(comp.sessions).some((s) => s.id === sessionId)) throw new UserError('ההצגה לא נמצאה');
    const reg = await prisma.registration.findUnique({ where: { competitionId_judgeId: { competitionId, judgeId } } });
    if (!reg || !regCovers(reg.sessions, sessionId) || reg.noShow) throw new UserError('השופט/ת אינו/ה רשום/ה ונוכח/ת בהצגה זו');
    const layout = await layoutForCompetition(comp.poolLayoutId);
    const positions = (layout?.positions ?? []).filter((p) => add.includes(p.id));
    if (positions.length !== add.length) throw new UserError('העמדה לא נמצאה');
    await prisma.$transaction(async (tx) => {
      await tx.assignment.deleteMany({ where: { competitionId, sessionId, judgeId, positionId: { in: remove } } });
      await tx.assignment.createMany({
        data: positions.map((p) => ({ competitionId, sessionId, positionId: p.id, positionLabel: p.label, role: p.defaultRole, judgeId, assignedById: me.id })),
        skipDuplicates: true,
      });
      // עמדה שמישהו אחר תפס בינתיים לא נוצרה
      const got = await tx.assignment.count({ where: { competitionId, sessionId, judgeId, positionId: { in: add } } });
      if (got !== positions.length) throw new UserError('חלק מהעמדות אוישו בינתיים. השיבוץ לא נשמר, יש לבחור שוב');
    });
    refresh(competitionId);
    return 'השיבוץ נשמר';
  });
}
