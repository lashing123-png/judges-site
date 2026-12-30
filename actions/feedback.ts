'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { assertUser } from '@/lib/authz';
import { audit } from '@/lib/audit';
import { run, UserError, type ActionResult } from '@/lib/action';
import { canGiveFeedback, feedbackWhere } from '@/lib/feedback';
import { FEEDBACK_ROLES, SCALE, sectionsFor } from '@/lib/feedbackForm';
import { NOTE_MAX, noteSize } from '@/lib/feedbackSheet';
import { readSignature } from '@/lib/signature';
import { fullName } from '@/lib/utils';

const line = (fd: FormData, k: string, max = 150) => String(fd.get(k) ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
// הסיכומים מודפסים בתוך מסגרת קבועה בטופס, ולכן חייבים להיכנס אליה
function text(fd: FormData, k: string, label: string) {
  const t = String(fd.get(k) ?? '').replace(/\r\n/g, '\n').trim();
  if (t.length > NOTE_MAX || noteSize(t) === null) throw new UserError(`הטקסט ב"${label}" ארוך מדי ולא נכנס למסגרת בטופס. יש לקצר אותו או להוריד שורות`);
  return t;
}

export async function saveFeedback(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const me = await assertUser();
    if (!(await canGiveFeedback(me))) throw new UserError('רק שופטים ראשיים יכולים למלא משוב חניכה');

    const traineeId = line(fd, 'traineeId');
    const trainee = traineeId ? await prisma.user.findFirst({ where: { id: traineeId, status: 'ACTIVE' } }) : null;
    if (traineeId && !trainee) throw new UserError('החניך/ה לא נמצא/ה. יש לרענן את העמוד');
    const traineeName = trainee ? fullName(trainee) : line(fd, 'traineeName');
    if (!traineeName) throw new UserError('יש לבחור חניך/ה, או להקליד שם');
    if (trainee?.id === me.id) throw new UserError('אי אפשר למלא משוב על עצמך');
    const mentorName = line(fd, 'mentorName');
    if (!mentorName) throw new UserError('יש להזין את שם החונך/ת');
    const competition = line(fd, 'competition');
    if (!competition) throw new UserError('יש להזין את שם התחרות');
    const day = line(fd, 'date');
    const date = new Date(day + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || isNaN(date.getTime())) throw new UserError('יש להזין תאריך');
    const role = line(fd, 'role');
    if (!FEEDBACK_ROLES.includes(role)) throw new UserError('יש לבחור תפקיד בהצגה');
    const sessionNo = Number(line(fd, 'sessionNo'));
    if (!Number.isInteger(sessionNo) || sessionNo < 1 || sessionNo > 50) throw new UserError('יש להזין מספר הצגת חניכה');

    const ratings: Record<string, number> = {};
    for (const i of sectionsFor(role).flatMap((s) => s.items)) {
      const v = fd.get(`r-${i.key}`);
      const mark = SCALE.find((x) => String(x.value) === v);
      if (!mark) throw new UserError(`חסרה הערכה בשורה "${i.title}". אם היא לא מתאימה, יש לסמן ל"ר`);
      ratings[i.key] = mark.value;
    }
    const next = line(fd, 'next');
    if (next !== 'ready' && next !== 'more') throw new UserError('יש לבחור המלצה להמשך');
    const strengths = text(fd, 'strengths', 'נקודות חוזקה בולטות');
    const improve = text(fd, 'improve', 'נקודות הדורשות תרגול נוסף');
    const notes = text(fd, 'notes', 'הערות כלליות ואירועים מיוחדים');
    if (!fd.get('mentorSign')) throw new UserError('חסרה חתימת החונך/ת');
    const mentorSign = readSignature(fd.get('mentorSign'));
    const traineeSign = fd.get('traineeSign') ? readSignature(fd.get('traineeSign')) : null;

    const row = await prisma.traineeFeedback.create({
      data: {
        traineeId: trainee?.id, traineeName, mentorName, competition, location: line(fd, 'location'), date, role, sessionNo, ratings,
        strengths, improve, notes,
        ready: next === 'ready', moreAt: next === 'more' ? line(fd, 'moreAt') : '',
        mentorSign, traineeSign, authorId: me.id, authorName: fullName(me),
      },
      select: { id: true },
    });
    await audit(me.id, 'מילוי משוב חניכה', `${traineeName}, ${competition}`);
    revalidatePath('/feedback');
    redirect(`/feedback/${row.id}?saved=1`);
  });
}

export async function deleteFeedback(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const me = await assertUser();
    const where = { AND: [{ id: line(fd, 'id') }, feedbackWhere(me)] };
    const row = await prisma.traineeFeedback.findFirst({ where, select: { traineeName: true, competition: true } });
    if (!row) throw new UserError('המשוב לא נמצא');
    await prisma.traineeFeedback.deleteMany({ where });
    await audit(me.id, 'מחיקת משוב חניכה', `${row.traineeName}, ${row.competition}`);
    revalidatePath('/feedback');
    redirect('/feedback');
  });
}
