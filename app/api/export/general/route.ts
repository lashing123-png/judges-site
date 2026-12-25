import * as XLSX from 'xlsx';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/authz';
import { fullName, sortByName } from '@/lib/utils';
import { REPORT_ROLES } from '@/lib/constants';
import { pickRoles, roleColumns } from '@/lib/roleFilter';
import { competitionCountsByJudge, parseRange, roleCountsByJudge } from '@/lib/roleCounts';

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response('Unauthorized', { status: 401 });
  if (!user.isAdmin) return new Response('Forbidden', { status: 403 }); // דוח כללי: אדמין בלבד

  const q = new URL(req.url).searchParams;
  const range = parseRange({ from: q.get('from'), to: q.get('to') });
  const picked = pickRoles(q.getAll('role'), REPORT_ROLES);
  const columns = roleColumns(picked);
  const [users, byJudge, compCounts] = await Promise.all([prisma.user.findMany({ where: { status: 'ACTIVE' } }), roleCountsByJudge(range), competitionCountsByJudge(range, picked.length ? columns : undefined)]);
  const rows = sortByName(users)
    .map((u) => {
      const row: Record<string, string | number> = { 'שם השופט': fullName(u) };
      let total = 0;
      columns.forEach((role) => {
        const n = byJudge.get(u.id)?.[role] ?? 0;
        row[role] = n || '';
        total += n;
      });
      row['סה״כ תפקידים'] = total;
      row['סה״כ תחרויות'] = compCounts.get(u.id) ?? 0;
      return row;
    })
    .filter((row) => !picked.length || Number(row['סה״כ תפקידים']) > 0);

  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  const day = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
  const period = range.from || range.to ? `תקופה: ${range.from ? day(range.from) : 'מההתחלה'} עד ${range.to ? day(range.to) : 'היום'}` : 'תקופה: כל התאריכים';
  const ws = XLSX.utils.aoa_to_sheet([[period], [`תפקידים: ${picked.join(', ') || 'כל התפקידים'}`]]);
  XLSX.utils.sheet_add_json(ws, rows, { origin: 'A3' });
  XLSX.utils.book_append_sheet(wb, ws, 'דוח כללי');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`דוח_שופטים_כללי${range.from || range.to ? `_${range.from ?? ''}_עד_${range.to ?? ''}` : ''}.xlsx`)}`,
    },
  });
}
