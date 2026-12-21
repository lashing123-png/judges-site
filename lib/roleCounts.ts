import { prisma } from './prisma';

// כמה פעמים שפט/ה כל שופט/ת בכל תפקיד: שיבוצים באתר + היסטוריה מיובאת
export async function roleCountsByJudge() {
  const [assigned, history] = await Promise.all([
    prisma.assignment.groupBy({ by: ['judgeId', 'role'], where: { judgeId: { not: null } }, _count: { _all: true } }),
    prisma.judgingHistory.groupBy({ by: ['judgeId', 'role'], where: { judgeId: { not: null } }, _count: { _all: true } }),
  ]);
  const out = new Map<string, Record<string, number>>();
  for (const g of [...assigned, ...history]) {
    if (!g.judgeId) continue;
    const m = out.get(g.judgeId) ?? {};
    m[g.role] = (m[g.role] ?? 0) + g._count._all;
    out.set(g.judgeId, m);
  }
  return out;
}

// בכמה תחרויות שונות שפט/ה כל שופט/ת (תחרות נספרת פעם אחת, גם עם כמה תפקידים או הצגות): שיבוצים באתר + היסטוריה מיובאת
export async function competitionCountsByJudge() {
  const [assigned, history] = await Promise.all([
    prisma.assignment.groupBy({ by: ['judgeId', 'competitionId'], where: { judgeId: { not: null } } }),
    prisma.judgingHistory.groupBy({ by: ['judgeId', 'competition', 'date', 'season'], where: { judgeId: { not: null } } }),
  ]);
  const seen = new Map<string, Set<string>>();
  const add = (judgeId: string, key: string) => {
    const s = seen.get(judgeId) ?? new Set<string>();
    s.add(key);
    seen.set(judgeId, s);
  };
  for (const a of assigned) if (a.judgeId) add(a.judgeId, a.competitionId);
  for (const h of history) if (h.judgeId) add(h.judgeId, `${h.competition}|${h.date?.toISOString().slice(0, 10) ?? h.season ?? ''}`);
  return new Map([...seen].map(([id, s]) => [id, s.size]));
}
