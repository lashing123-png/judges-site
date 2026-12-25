'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { assertManage } from '@/lib/authz';
import { audit } from '@/lib/audit';
import { run, UserError, type ActionResult } from '@/lib/action';
import { imageType } from '@/lib/photo';
import { fullName, sessionsOf, WHOLE_COMPETITION } from '@/lib/utils';

const MAX_BYTES = 300 * 1024;

function refresh(competitionId: string) {
  revalidatePath(`/head/${competitionId}`);
  revalidatePath('/head');
  revalidatePath('/competitions');
}

// חתימה על דוח השופט/ת הראשי/ת: תמיד בשם מי שמחובר/ת, חתימה אחת לכל אחד/ת על כל הצגה או על כל התחרות. לא נועלת את הדוח
export async function signReport(input: { competitionId: string; sessionId: string; image: string }): Promise<ActionResult> {
  return run(async () => {
    const competitionId = String(input.competitionId);
    const me = await assertManage(competitionId);
    const comp = await prisma.competition.findUnique({ where: { id: competitionId }, select: { name: true, sessions: true } });
    if (!comp) throw new UserError('התחרות לא נמצאה');
    const session = [WHOLE_COMPETITION, ...sessionsOf(comp.sessions)].find((s) => s.id === input.sessionId);
    if (!session) throw new UserError('ההצגה לא נמצאה. יש לרענן את הדף');
    const m = /^data:image\/png;base64,([A-Za-z0-9+/]+=*)$/.exec(String(input.image));
    const data = Buffer.from(m?.[1] ?? '', 'base64');
    if (imageType(data) !== 'image/png' || data.length > MAX_BYTES) throw new UserError('החתימה לא נקלטה. יש לנקות ולחתום שוב');
    const row = { signerName: fullName(me), data, signedAt: new Date() };
    await prisma.reportSignature.upsert({
      where: { competitionId_sessionId_signerId: { competitionId, sessionId: session.id, signerId: me.id } },
      update: row,
      create: { competitionId, sessionId: session.id, signerId: me.id, ...row },
    });
    await audit(me.id, 'חתימה על דוח שופט ראשי', `${comp.name}, ${session.label}`);
    refresh(competitionId);
    return session === WHOLE_COMPETITION ? 'הדוח נחתם' : 'ההצגה נחתמה';
  });
}

// ביטול חתימה: מי שחתם/ה, או אדמין
export async function removeSignature(_p: ActionResult, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const competitionId = String(fd.get('competitionId') ?? '');
    const me = await assertManage(competitionId);
    const sig = await prisma.reportSignature.findFirst({
      where: { id: String(fd.get('signatureId') ?? ''), competitionId },
      select: { id: true, signerId: true, signerName: true, competition: { select: { name: true } } },
    });
    if (!sig) throw new UserError('החתימה כבר הוסרה');
    if (sig.signerId !== me.id && !me.isAdmin) throw new UserError('רק מי שחתם/ה או מנהל/ת המערכת יכולים לבטל את החתימה');
    await prisma.reportSignature.delete({ where: { id: sig.id } });
    await audit(me.id, 'ביטול חתימה על דוח שופט ראשי', `${sig.competition.name}, ${sig.signerName}`);
    refresh(competitionId);
    return 'החתימה בוטלה';
  });
}
