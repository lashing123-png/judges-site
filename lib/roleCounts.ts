import { prisma } from './prisma';
import { OTHER_ROLE, ROLE_OPTIONS } from './constants';
import { iso } from './utils';

// טווח תאריכים לדוח (YYYY-MM-DD, כולל שני הקצוות). קצה ריק = בלי הגבלה מאותו צד
export type DateRange = { from?: string; to?: string };

const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
export function parseRange(p: { from?: string | null; to?: string | null }): DateRange {
  let from = isDay(p.from) ? p.from : undefined;
  let to = isDay(p.to) ? p.to : undefined;
  if (from && to && from > to) [from, to] = [to, from];
  return { from, to };
}
// תפקיד שלא ברשימה נספר כ"תפקיד אחר"
const reportRole = (name: string) => (ROLE_OPTIONS.includes(name) ? name : OTHER_ROLE);
const inRange = (day: string, r: DateRange) => (!r.from || day >= r.from) && (!r.to || day <= r.to);
const dateWhere = (r: DateRange) =>
  r.from || r.to ? { date: { ...(r.from && { gte: new Date(r.from + 'T00:00:00Z') }), ...(r.to && { lte: new Date(r.to + 'T23:59:59.999Z') }) } } : {};

// יום ההצגה של שיבוץ באתר: ממזהה ההצגה מהאיגוד (isr-YYYYMMDD), ואחרת היום הראשון של התחרות
const assignmentDay = (a: { sessionId: string; competition: { date: Date } }) => {
  const m = a.sessionId.match(/^isr-(\d{4})(\d{2})(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : iso(a.competition.date);
};
async function siteAssignments(r: DateRange) {
  const list = await prisma.assignment.findMany({
    where: { judgeId: { not: null } },
    select: { judgeId: true, role: true, competitionId: true, sessionId: true, competition: { select: { date: true } } },
  });
  return list.filter((a) => inRange(assignmentDay(a), r)) as (Omit<(typeof list)[number], 'judgeId'> & { judgeId: string })[];
}

// כמה פעמים שפט/ה כל שופט/ת בכל תפקיד: שיבוצים באתר + היסטוריה מיובאת
export async function roleCountsByJudge(r: DateRange = {}) {
  const [assigned, history] = await Promise.all([
    siteAssignments(r),
    prisma.judgingHistory.groupBy({ by: ['judgeId', 'role'], where: { judgeId: { not: null }, ...dateWhere(r) }, _count: { _all: true } }),
  ]);
  const out = new Map<string, Record<string, number>>();
  const add = (judgeId: string, name: string, n: number) => {
    const role = reportRole(name);
    const m = out.get(judgeId) ?? {};
    m[role] = (m[role] ?? 0) + n;
    out.set(judgeId, m);
  };
  for (const a of assigned) add(a.judgeId, a.role, 1);
  for (const g of history) if (g.judgeId) add(g.judgeId, g.role, g._count._all);
  return out;
}

// בכמה תחרויות שונות שפט/ה כל שופט/ת (תחרות נספרת פעם אחת, גם עם כמה תפקידים או הצגות): שיבוצים באתר + היסטוריה מיובאת.
// roles: רק תחרויות שבהן שימש/ה באחד מהתפקידים האלה
export async function competitionCountsByJudge(r: DateRange = {}, roles?: string[]) {
  const [assigned, history] = await Promise.all([
    siteAssignments(r),
    prisma.judgingHistory.groupBy({ by: ['judgeId', 'competition', 'date', 'season', 'role'], where: { judgeId: { not: null }, ...dateWhere(r) } }),
  ]);
  const seen = new Map<string, Set<string>>();
  const add = (judgeId: string, key: string) => {
    const s = seen.get(judgeId) ?? new Set<string>();
    s.add(key);
    seen.set(judgeId, s);
  };
  const wanted = (role: string) => !roles || roles.includes(reportRole(role));
  for (const a of assigned) if (wanted(a.role)) add(a.judgeId, a.competitionId);
  for (const h of history) if (h.judgeId && wanted(h.role)) add(h.judgeId, `${h.competition}|${h.date?.toISOString().slice(0, 10) ?? h.season ?? ''}`);
  return new Map([...seen].map(([id, s]) => [id, s.size]));
}
