import * as XLSX from 'xlsx';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, canManage } from '@/lib/authz';
import { fullName, lodgingLabel, mapSessionsOf, regCovers, regStatusLabel, regSessionsLabel, sessionFilter, sessionsOf, sortByJudgeName, WHOLE_COMPETITION } from '@/lib/utils';
import { parseExperienceRoles, trainingLabel, volunteerName } from '@/lib/constants';
import { fmtDate } from '@/components/DateText';

// ?day=YYYY-MM-DD או ?session=<הצגה>: רק ההצגות, השופטים והשיבוצים שלהם, וההערות שנכתבו באותו יום.
// דוח שופט ראשי לתחרות: סיכום, נוכחות, שיבוצים במפה לפי הצגה, והערות. אדמין או שופט/ת ראשי/ת של התחרות בלבד.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const params = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return new Response('Unauthorized', { status: 401 });
  if (!(await canManage(user, params.id))) return new Response('Forbidden', { status: 403 });

  const comp = await prisma.competition.findUnique({ where: { id: params.id }, include: { headJudges: { include: { judge: true } }, signatures: { select: { sessionId: true, signerName: true, signedAt: true }, orderBy: { signedAt: 'asc' } } } });
  if (!comp) return new Response('Not found', { status: 404 });
  const q = new URL(req.url).searchParams;
  const { day, session, sessions: shown } = sessionFilter(comp, { day: q.get('day'), session: q.get('session') });
  const sessions = day ? shown : sessionsOf(comp.sessions);
  const [allRegs, allAssigns, allNotes] = await Promise.all([
    prisma.registration.findMany({ where: { competitionId: comp.id }, include: { judge: true } }),
    prisma.assignment.findMany({ where: { competitionId: comp.id }, include: { judge: true } }),
    prisma.note.findMany({ where: { competitionId: comp.id }, include: { author: true }, orderBy: { createdAt: 'asc' } }),
  ]);

  const regs = day ? allRegs.filter((r) => shown.some((s) => regCovers(r.sessions, s.id))) : allRegs;
  const assigns = day ? allAssigns.filter((a) => shown.some((s) => s.id === a.sessionId)) : allAssigns;
  const notes = day ? allNotes.filter((n) => n.createdAt.toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }) === day.id) : allNotes;

  const signedBy = (sessionId: string) =>
    comp.signatures.filter((x) => x.sessionId === sessionId).map((x) => `${x.signerName}, ${x.signedAt.toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' })}`).join(' | ') || 'לא נחתם';
  const signSessions = session ? [session] : sessions;

  const summary = [
    ['תחרות', comp.name],
    ['תאריך', fmtDate(comp.date, comp.endDate)],
    ...(session ? [['הדוח להצגה', session.label]] : day ? [['הדוח ליום', day.label]] : []),
    ['מיקום', comp.location],
    ['תחרות ליגה', comp.isLeague ? 'כן' : 'לא'],
    ['שופטים ראשיים', sortByJudgeName(comp.headJudges).map((h) => fullName(h.judge)).join(', ')],
    ['הצגות', sessions.length ? sessions.map((s) => s.label).join(', ') : 'כל התחרות'],
    ['שופטים רשומים', regs.length],
    ['הגיעו', regs.filter((r) => !r.noShow).length],
    ['לא הגיעו', regs.filter((r) => r.noShow).length],
    ['הצטרפו במקום', regs.filter((r) => r.walkIn).length],
    ['שיבוצים במפה', assigns.length],
    ['חתימה דיגיטלית, כל התחרות', signedBy(WHOLE_COMPETITION.id)],
    ...(sessionsOf(comp.sessions).length > 1 ? signSessions.map((s) => [`חתימה דיגיטלית, ${s.label}`, signedBy(s.id)]) : []),
    ['הופק', new Date().toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' })],
  ];
  const attendance = sortByJudgeName(regs).map((r) => ({
    'שם השופט': fullName(r.judge),
    'טלפון': r.judge.phone,
    'אגודה': r.judge.club,
    'הצגות': day ? sessions.filter((s) => regCovers(r.sessions, s.id)).map((s) => s.label).join(', ') : regSessionsLabel(r.sessions, sessions),
    'לינה': lodgingLabel(r),
    'סטטוס': regStatusLabel(r),
    'הכשרה': trainingLabel(parseExperienceRoles(r.judge.roleExperience)),
  }));
  const order = new Map(sessions.map((s, i) => [s.id, i]));
  const assignments = [...assigns]
    .sort((a, b) => (order.get(a.sessionId) ?? 99) - (order.get(b.sessionId) ?? 99) || a.positionLabel.localeCompare(b.positionLabel, 'he', { numeric: true }))
    .map((a) => ({
      'הצגה': mapSessionsOf(comp.sessions).find((s) => s.id === a.sessionId)?.label ?? a.sessionId,
      'עמדה': a.positionLabel,
      'תפקיד': a.role,
      'שופט/ת': a.judge ? fullName(a.judge) : volunteerName(a.volunteerClub),
    }));
  const noteRows = notes.map((n) => ({
    'זמן': n.createdAt.toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' }),
    'כותב/ת': fullName(n.author),
    'הערה': n.text,
  }));

  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  const add = (ws: XLSX.WorkSheet, name: string, widths: number[]) => {
    ws['!cols'] = widths.map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  };
  add(XLSX.utils.aoa_to_sheet(summary), 'סיכום', [34, 60]);
  add(attendance.length ? XLSX.utils.json_to_sheet(attendance) : XLSX.utils.aoa_to_sheet([['אין שופטים רשומים']]), 'נוכחות', [22, 14, 22, 40, 8, 16, 28]);
  add(assignments.length ? XLSX.utils.json_to_sheet(assignments) : XLSX.utils.aoa_to_sheet([['אין שיבוצים במפה']]), 'שיבוצים', [26, 16, 24, 22]);
  add(noteRows.length ? XLSX.utils.json_to_sheet(noteRows) : XLSX.utils.aoa_to_sheet([['אין הערות']]), 'הערות', [20, 20, 80]);

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`דוח_שופט_ראשי_${comp.name}${session ? `_${session.label.replace(/[\\/:*?"<>|]/g, '-')}` : day ? `_${day.id}` : ''}.xlsx`)}`,
    },
  });
}
