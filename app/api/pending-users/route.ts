import { getCurrentUser } from '@/lib/authz';
import { prisma } from '@/lib/prisma';

// מספר בקשות ההרשמה שממתינות, לעדכון ההתראה כשהאתר כבר פתוח
export async function GET() {
  const me = await getCurrentUser();
  if (!me?.isAdmin) return new Response(null, { status: 403 });
  return Response.json({ count: await prisma.user.count({ where: { status: 'PENDING' } }) }, { headers: { 'Cache-Control': 'no-store' } });
}
