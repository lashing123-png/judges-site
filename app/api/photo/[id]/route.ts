import type { User } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, managesAll } from '@/lib/authz';

// מי רואה תמונה: השופט/ת, מנהל/ת, פרופיל שופט/ת ראשי/ת, ושופט/ת ראשי/ת של תחרות שהשופט/ת רשום/ה אליה
async function canSee(me: User, id: string) {
  if (me.id === id || managesAll(me)) return true;
  return !!(await prisma.registration.findFirst({ where: { judgeId: id, competition: { headJudges: { some: { judgeId: me.id } } } }, select: { id: true } }));
}

export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const me = await getCurrentUser();
  if (!me) return new Response('Unauthorized', { status: 401 });
  if (!(await canSee(me, id))) return new Response('Forbidden', { status: 403 });
  const p = await prisma.userPhoto.findUnique({ where: { userId: id } });
  if (!p) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(p.data), {
    headers: {
      'Content-Type': p.type,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-cache',
    },
  });
}
