import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import type { User } from '@prisma/client';
import { authOptions } from './auth';
import { prisma } from './prisma';
import { UserError } from './action';
import { hasHeadProfile } from './constants';

/*
 * מודל ההרשאות (מקור האמת בשרת):
 *  - אדמין: User.isAdmin (גלובלי)
 *  - פרופיל שופט/ת ראשי/ת: סימון "שופט ראשי" בדרג כלשהו בכרטיס (רק אדמין מסמן). עמוד השופט הראשי ודוח הרישום בכל התחרויות
 *  - שופט/ת ראשי/ת בתחרות: דרך טבלת CompetitionHeadJudge, ספציפי לתחרות (גם בלי הסימון בכרטיס)
 *  - כל השאר: שופט/ת רגיל/ה
 * המשתמש/ת נטען/ת מהמסד בכל בקשה, כך שהשבתה או שינוי הרשאה נכנסים לתוקף מיד.
 */

export async function getCurrentUser(): Promise<User | null> {
  const s = await getServerSession(authOptions);
  const id = s?.user?.id;
  if (!id) return null;
  const u = await prisma.user.findUnique({ where: { id } });
  return u && u.status === 'ACTIVE' ? u : null;
}

// לשימוש בעמודים: מפנה להתחברות אם אין משתמש/ת
export async function requireUser(): Promise<User> {
  const u = await getCurrentUser();
  if (!u) redirect('/login');
  return u;
}

export async function requireAdminPage(): Promise<User> {
  const u = await requireUser();
  if (!u.isAdmin) redirect('/profile');
  return u;
}

// לשימוש ב-Server Actions ו-API: זורק שגיאה במקום להפנות
export async function assertUser(): Promise<User> {
  const u = await getCurrentUser();
  if (!u) throw new UserError('יש להתחבר מחדש');
  return u;
}

export async function assertAdmin(): Promise<User> {
  const u = await assertUser();
  if (!u.isAdmin) throw new UserError('אין הרשאה לפעולה זו');
  return u;
}

export async function isHeadOf(userId: string, competitionId: string) {
  const r = await prisma.competitionHeadJudge.findUnique({
    where: { competitionId_judgeId: { competitionId, judgeId: userId } },
  });
  return !!r;
}

export const managesAll = (user: User) => user.isAdmin || hasHeadProfile(user.roleExperience);

export async function canManage(user: User, competitionId: string) {
  return managesAll(user) || (await isHeadOf(user.id, competitionId));
}

export async function assertManage(competitionId: string): Promise<User> {
  const u = await assertUser();
  if (!(await canManage(u, competitionId))) throw new UserError('אין הרשאה לפעולה זו');
  return u;
}

// בלי תחרויות שנוקו מהרשימות (archivedAt)
export async function managedCompetitionIds(user: User): Promise<string[]> {
  if (managesAll(user)) return (await prisma.competition.findMany({ where: { archivedAt: null }, select: { id: true } })).map((c) => c.id);
  return (await prisma.competitionHeadJudge.findMany({ where: { judgeId: user.id, competition: { archivedAt: null } }, select: { competitionId: true } })).map(
    (r) => r.competitionId,
  );
}
