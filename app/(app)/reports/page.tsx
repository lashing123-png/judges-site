import { prisma } from '@/lib/prisma';
import { requireUser, managedCompetitionIds } from '@/lib/authz';
import { fullName, lodgingLabel, regSessionsLabel, regStatusLabel, sessionsOf, sortByJudgeName, sortByName } from '@/lib/utils';
import TableSearch from '@/components/TableSearch';
import Phone from '@/components/Phone';
import GeneralReportTable, { type GeneralRow } from '@/components/GeneralReportTable';
import { competitionCountsByJudge, parseRange, roleCountsByJudge } from '@/lib/roleCounts';

export default async function ReportsPage(props: { searchParams: Promise<{ c?: string; from?: string; to?: string }> }) {
  const searchParams = await props.searchParams;
  const user = await requireUser();
  const ids = await managedCompetitionIds(user);
  const comps = await prisma.competition.findMany({ where: { id: { in: ids } }, orderBy: { date: 'asc' } });

  if (!comps.length && !user.isAdmin)
    return <div className="notice lock">דו״ח רישום זמין למנהל/ת ולשופט/ת הראשי/ת של אותה תחרות.</div>;

  const comp = comps.find((c) => c.id === searchParams.c) ?? comps[0];
  const regs = comp ? sortByJudgeName(await prisma.registration.findMany({ where: { competitionId: comp.id }, include: { judge: true } })) : [];
  const sessions = comp ? sessionsOf(comp.sessions) : [];

  const range = parseRange(searchParams);
  const filtered = !!(range.from || range.to);
  const rangeQs = new URLSearchParams({ ...(range.from && { from: range.from }), ...(range.to && { to: range.to }) }).toString();
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  const seasonStart = `${+today.slice(0, 4) - (+today.slice(5, 7) < 9 ? 1 : 0)}-09-01`;
  const quick = [
    { label: 'העונה הנוכחית', from: seasonStart, to: '' },
    { label: 'העונה הקודמת', from: `${+seasonStart.slice(0, 4) - 1}-09-01`, to: `${seasonStart.slice(0, 4)}-08-31` },
    { label: `שנת ${today.slice(0, 4)}`, from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` },
  ];
  const reportHref = (from: string, to: string) =>
    `/reports?${new URLSearchParams({ ...(comp && { c: comp.id }), ...(from && { from }), ...(to && { to }) })}#general`;

  let matrix: GeneralRow[] = [];
  if (user.isAdmin) {
    const [users, byJudge, compCounts] = await Promise.all([prisma.user.findMany({ where: { status: 'ACTIVE' } }), roleCountsByJudge(range), competitionCountsByJudge(range)]);
    matrix = sortByName(users).map((u) => {
      const counts = byJudge.get(u.id) ?? {};
      const total = Object.values(counts).reduce((a, b) => a + b, 0);
      return { id: u.id, name: fullName(u), club: u.club, counts, total, competitions: compCounts.get(u.id) ?? 0 };
    });
  }

  return (
    <div className="stack">
      {comp && (
        <div className="card">
          <div className="row between" style={{ marginBottom: 12 }}>
            <div>
              <h2 className="jud-heading h2">דוח רישום לתחרות</h2>
              <p className="small muted">שם, טלפון, הצגות ולינה, לפי תחרות נבחרת.</p>
            </div>
            <div className="row">
              <form method="get" className="row">
                <select className="jud-input" style={{ width: 'auto' }} name="c" defaultValue={comp.id}>
                  {comps.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
                </select>
                {range.from && <input type="hidden" name="from" value={range.from} />}
                {range.to && <input type="hidden" name="to" value={range.to} />}
                <button className="jud-btn-ghost" type="submit">הצגה</button>
              </form>
              <a className="jud-btn-ghost" href={`/api/export/registrations/${comp.id}`}>ייצוא ל-Excel</a>
            </div>
          </div>
          {regs.length > 0 && <TableSearch scope="[data-report-regs]" />}
          <div className="tblwrap" data-report-regs>
            <table className="jud-table cards">
              <thead><tr><th>שם השופט</th><th>טלפון</th><th>הצגות</th><th>לינה</th><th>סטטוס</th></tr></thead>
              <tbody>
                {regs.length === 0 && <tr><td colSpan={5} className="muted" style={{ textAlign: 'center', padding: 16 }}>אין רישומים לתחרות זו</td></tr>}
                {regs.map((r) => (
                  <tr key={r.id} data-search={`${fullName(r.judge)} ${r.judge.club}`}>
                    <td>{fullName(r.judge)}</td>
                    <td><Phone value={r.judge.phone} /></td>
                    <td className="small">{regSessionsLabel(r.sessions, sessions)}</td>
                    <td>{lodgingLabel(r)}</td>
                    <td className="small">{regStatusLabel(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {user.isAdmin && (
        <div className="card" id="general" style={{ scrollMarginTop: 16 }}>
          <div className="row between" style={{ marginBottom: 12 }}>
            <div>
              <h2 className="jud-heading h2">דוח שופטים כללי</h2>
              <p className="small muted">בכמה ובאילו תפקידים שפט/ה כל שופט/ת, לאורך כל התחרויות (כולל היסטוריית השיפוט שיובאה). לחיצה על כותרת ממיינת לפי העמודה.</p>
            </div>
            <a className="jud-btn-ghost" href={`/api/export/general${rangeQs ? `?${rangeQs}` : ''}`}>ייצוא ל-Excel</a>
          </div>
          <form method="get" action="/reports#general" className="row end" style={{ marginBottom: 8 }}>
            {comp && <input type="hidden" name="c" value={comp.id} />}
            <div>
              <label className="lbl" htmlFor="gen-from">מתאריך</label>
              <input id="gen-from" className="jud-input jud-mono" type="date" name="from" defaultValue={range.from ?? ''} key={`f${range.from}`} />
            </div>
            <div>
              <label className="lbl" htmlFor="gen-to">עד תאריך</label>
              <input id="gen-to" className="jud-input jud-mono" type="date" name="to" defaultValue={range.to ?? ''} key={`t${range.to}`} />
            </div>
            <button className="jud-btn-primary" type="submit">סינון</button>
            {filtered && <a className="jud-btn-ghost" href={reportHref('', '')}>כל התאריכים</a>}
          </form>
          <div className="row" style={{ gap: 6, marginBottom: 12 }}>
            {quick.map((x) => (
              <a key={x.label} className={`jud-btn-ghost sm ${range.from === x.from && (range.to ?? '') === x.to ? 'on' : ''}`} href={reportHref(x.from, x.to)} style={{ textDecoration: 'none' }}>{x.label}</a>
            ))}
          </div>
          <p className="small" role="status" style={{ marginBottom: 10 }}>
            {filtered
              ? <>מוצגים תפקידים ותחרויות {range.from ? `מ-${range.from.split('-').reverse().join('/')}` : 'מההתחלה'} {range.to ? `עד ${range.to.split('-').reverse().join('/')}` : 'עד היום'}. שיבוץ נספר לפי יום ההצגה.</>
              : <span className="muted">מוצגים כל התאריכים.</span>}
          </p>
          <TableSearch scope="[data-report-general]" />
          <div className="tblwrap" data-report-general>
            <GeneralReportTable rows={matrix} />
          </div>
        </div>
      )}
    </div>
  );
}
