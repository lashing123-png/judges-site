import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import type { Prisma, User } from '@prisma/client';
import { authOptions } from './auth';
import { prisma } from './prisma';
import { UserError } from './action';
import { hasHeadProfile } from './constants';

/*
 * מודל ההרשאות (מקור האמת בשרת):
 *  - אדמין: User.isAdmin (גלובלי)
 *  - פרופיל שופט/ת ראשי/ת: סימון "שופט ראשי" בדרג כלשהו בכרטיס (רק אדמין מסמן). ניהול כל תחרות שאין לה שופטים ראשיים משלה
 *  - שופט/ת ראשי/ת בתחרות: דרך טבלת CompetitionHeadJudge, ספציפי לתחרות (גם בלי הסימון בכרטיס).
 *    ברגע שאדמין שיבץ/ה שופטים ראשיים לתחרות, רק הם ואדמין מנהלים אותה. שאר בעלי הפרופיל רואים אותה בצפייה בלבד (viewableWhere)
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

// יש גישה לעמוד השופט הראשי (לא בהכרח לכל תחרות: ראו managedWhere)
export const managesAll = (user: User) => user.isAdmin || hasHeadProfile(user.roleExperience);

// אילו תחרויות המשתמש/ת מנהל/ת (שיבוץ, נוכחות, טלפונים, דוחות). המקום היחיד שבו הכלל מוגדר.
export function managedWhere(user: User): Prisma.CompetitionWhereInput {
  if (user.isAdmin) return {};
  const own: Prisma.CompetitionWhereInput = { headJudges: { some: { judgeId: user.id } } };
  return managesAll(user) ? { OR: [own, { headJudges: { none: {} } }] } : own;
}

export async function canManage(user: User, competitionId: string) {
  return !!(await prisma.competition.findFirst({ where: { AND: [{ id: competitionId }, managedWhere(user)] }, select: { id: true } }));
}

// אילו תחרויות אפשר לפתוח בעמוד השופט הראשי, לפחות לצפייה. בעלי פרופיל שופט/ת ראשי/ת: כל התחרויות.
// צפייה לא נותנת שום פעולה: כל שינוי, טלפונים ודוחות דורשים canManage / assertManage
export function viewableWhere(user: User): Prisma.CompetitionWhereInput {
  return managesAll(user) ? {} : managedWhere(user);
}

export async function canView(user: User, competitionId: string) {
  return !!(await prisma.competition.findFirst({ where: { AND: [{ id: competitionId }, viewableWhere(user)] }, select: { id: true } }));
}

export async function assertManage(competitionId: string): Promise<User> {
  const u = await assertUser();
  if (!(await canManage(u, competitionId))) throw new UserError('אין הרשאה לפעולה זו');
  return u;
}

// בלי תחרויות שנוקו מהרשימות (archivedAt)
export async function managedCompetitionIds(user: User): Promise<string[]> {
  return (await prisma.competition.findMany({ where: { AND: [{ archivedAt: null }, managedWhere(user)] }, select: { id: true } })).map((c) => c.id);
}
