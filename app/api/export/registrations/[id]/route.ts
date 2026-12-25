import * as XLSX from 'xlsx';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, canManage } from '@/lib/authz';
import { fullName, lodgingLabel, regSessionsLabel, regStatusLabel, sessionsOf, sortByJudgeName } from '@/lib/utils';
import { competitionRoles, pickRoles, UNASSIGNED } from '@/lib/roleFilter';

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const params = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return new Response('Unauthorized', { status: 401 });
  // דו"ח רישום: אדמין או שופט/ת ראשי/ת של אותה תחרות בלבד
  if (!(await canManage(user, params.id))) return new Response('Forbidden', { status: 403 });

  const comp = await prisma.competition.findUnique({ where: { id: params.id } });
  if (!comp) return new Response('Not found', { status: 404 });
  const sessions = sessionsOf(comp.sessions);
  const regs = await prisma.registration.findMany({ where: { competitionId: comp.id }, include: { judge: true } });

  const roles = competitionRoles(await prisma.assignment.findMany({ where: { competitionId: comp.id }, select: { judgeId: true, role: true } }));
  const picked = pickRoles(new URL(req.url).searchParams.getAll('crole'), roles.options);

  const rows = sortByJudgeName(regs.filter((r) => roles.matches(r.judgeId, picked))).map((r) => ({
    'שם השופט': fullName(r.judge),
    'טלפון': r.judge.phone,
    'הצגות': regSessionsLabel(r.sessions, sessions),
    'תפקידים': roles.rolesOf(r.judgeId).join(', ') || UNASSIGNED,
    'לינה': lodgingLabel(r),
    'סטטוס': regStatusLabel(r),
  }));
  return xlsxResponse(rows, 'רישום', `רישום_${comp.name}.xlsx`);
}

function xlsxResponse(rows: Record<string, string>[], sheet: string, filename: string) {
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, rows.length ? XLSX.utils.json_to_sheet(rows) : XLSX.utils.aoa_to_sheet([['אין שופטים מתאימים']]), sheet);
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
    },
  });
}
