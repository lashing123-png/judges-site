'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { assertAdmin, assertUser } from '@/lib/authz';
import { audit } from '@/lib/audit';
import { run, UserError, type ActionResult } from '@/lib/action';
import { fmtDate } from '@/components/DateText';
import { canTeach } from '@/lib/courses';
import { fullName } from '@/lib/utils';

const str = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const YEAR_MS = 366 * 86_400_000;

function refresh() {
  revalidatePath('/courses');
  revalidatePath('/reports/travel');
  revalidatePath('/profile', 'layout');
}

function readMeetings(raw: string) {
  let list: unknown;
  try {
    list = JSON.parse(raw);
  } catch {
    list = null;
  }
  const out = new Map<string, { date: Date; online: boolean; lodging: boolean }>();
  for (const m of Array.isArray(list) ? list.slice(0, 60) : []) {
    const day = String(m?.date ?? '');
    if (!day) continue;
    const date = new Date(day + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || isNaN(date.getTime()) || Math.abs(date.getTime() - Date.now()) > 2 * YEAR_MS) throw new UserError('אחד התאריכים לא תקין');
    if (out.has(day)) throw new UserError(`התאריך ${fmtDate(date)} מופיע פעמיים`);
    out.set(day, { date, online: m.online === true, lodging: m.lodging === true && m.online !== true });
  }
  if (!out.size) throw new UserError('יש להזין לפחות תאריך אחד');
  return [...out.values()];
}

// רישום מפגשים למעביר/ת קורס אחד/ת או יותר. מה שאדמין רושם/ת מאושר מיד, וכל השאר ממתין לאישור
export async function addMeetings(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const me = await assertUser();
    if (!canTeach(me)) throw new UserError('אין הרשאה לפעולה זו');
    const meetings = readMeetings(String(fd.get('meetings') ?? ''));
    const judgeIds = [...new Set(fd.getAll('judgeId').map(String))];
    if (!judgeIds.length) throw new UserError('יש לבחור מי העביר/ה את הקורס');
    const judges = await prisma.user.findMany({ where: { id: { in: judgeIds }, isInstructor: true, status: 'ACTIVE' } });
    if (judges.length !== judgeIds.length) throw new UserError('חלק ממי שנבחרו כבר לא מסומנים כמעבירי קורסים. יש לרענן את העמוד');
    const existing = str(fd, 'courseId');
    const name = str(fd, 'name');
    const location = str(fd, 'location');
    if (!existing && !name) throw new UserError('יש להזין את שם הקורס');
    if (!existing && !location && meetings.some((m) => !m.online)) throw new UserError('יש להזין את כתובת הקורס, כדי שאפשר יהיה לחשב מרחק');

    const label = await prisma.$transaction(async (tx) => {
      const course = existing ? await tx.course.findUnique({ where: { id: existing } }) : await tx.course.create({ data: { name, location } });
      if (!course) throw new UserError('הקורס לא נמצא. יש לרענן את העמוד');
      if (!course.location && meetings.some((m) => !m.online)) throw new UserError('לקורס הזה אין כתובת. אדמין יכול/ה להוסיף אותה בעריכת הקורס');
      const dup = await tx.courseMeeting.findFirst({ where: { courseId: course.id, judgeId: { in: judgeIds }, date: { in: meetings.map((m) => m.date) } }, include: { judge: true } });
      if (dup) throw new UserError(`המפגש ב-${fmtDate(dup.date)} כבר רשום אצל ${fullName(dup.judge)}. שום דבר לא נשמר`);
      await tx.courseMeeting.createMany({
        data: judgeIds.flatMap((judgeId) => meetings.map((m) => ({ ...m, courseId: course.id, judgeId, ...(me.isAdmin && { approvedAt: new Date(), approvedById: me.id }) }))),
      });
      return course.name;
    });
    await audit(me.id, 'רישום מפגשי קורס', `${label}, ${judges.map(fullName).join(', ')}: ${meetings.map((m) => fmtDate(m.date)).join(', ')}`);
    refresh();
    const n = meetings.length === 1 ? 'המפגש נרשם' : `${meetings.length} מפגשים נרשמו`;
    const who = judges.length > 1 ? ` ל-${judges.length} מעבירי קורס` : '';
    return me.isAdmin ? `${n}${who}, וזה כבר בדוח החזר הנסיעות` : `${n}${who}. אחרי אישור אדמין זה ייכנס לדוח החזר הנסיעות`;
  });
}

export async function approveMeetings(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const me = await assertAdmin();
    const ids = fd.getAll('meetingId').map(String);
    const where = { id: { in: ids }, approvedAt: null };
    const list = await prisma.courseMeeting.findMany({ where, include: { course: true, judge: true }, orderBy: { date: 'asc' } });
    if (!list.length) throw new UserError('המפגשים כבר טופלו. יש לרענן את העמוד');
    await prisma.courseMeeting.updateMany({ where: { id: { in: list.map((m) => m.id) }, approvedAt: null }, data: { approvedAt: new Date(), approvedById: me.id } });
    await audit(me.id, 'אישור מפגשי קורס', `${list[0].course.name}, ${fullName(list[0].judge)}: ${list.map((m) => fmtDate(m.date)).join(', ')}`);
    refresh();
    return 'אושר';
  });
}

// מחיקת מפגש: מעבירי הקורסים רושמים זה לזה, ולכן יכולים למחוק כל מפגש שעוד לא אושר. אדמין יכול/ה למחוק כל מפגש. קורס שנשאר בלי מפגשים נמחק
export async function deleteMeeting(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const me = await assertUser();
    if (!canTeach(me)) throw new UserError('אין הרשאה לפעולה זו');
    const m = await prisma.courseMeeting.findUnique({ where: { id: str(fd, 'meetingId') }, include: { course: true, judge: true } });
    if (!m) throw new UserError('המפגש לא נמצא');
    if (!me.isAdmin && m.approvedAt) throw new UserError('המפגש כבר אושר. כדי לשנות אותו יש לפנות לאדמין');
    await prisma.$transaction([
      prisma.courseMeeting.deleteMany({ where: { id: m.id, ...(!me.isAdmin && { approvedAt: null }) } }),
      prisma.course.deleteMany({ where: { id: m.courseId, meetings: { none: {} } } }),
    ]);
    await audit(me.id, 'מחיקת מפגש קורס', `${m.course.name}, ${fullName(m.judge)}: ${fmtDate(m.date)}`);
    refresh();
    return 'המפגש נמחק';
  });
}

export async function updateCourse(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const me = await assertAdmin();
    const id = str(fd, 'courseId');
    const name = str(fd, 'name');
    const location = str(fd, 'location');
    if (!name) throw new UserError('יש להזין את שם הקורס');
    if (!location && (await prisma.courseMeeting.count({ where: { courseId: id, online: false } }))) throw new UserError('יש להזין כתובת, כי יש בקורס מפגשים שאינם בזום');
    if (!(await prisma.course.updateMany({ where: { id }, data: { name, location } })).count) throw new UserError('הקורס לא נמצא');
    await audit(me.id, 'עריכת קורס', `${name}, ${location}`);
    refresh();
    return 'הקורס עודכן';
  });
}
