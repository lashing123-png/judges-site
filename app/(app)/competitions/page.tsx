import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/authz';
import { competitionPassed, signState } from '@/lib/utils';
import DateText from '@/components/DateText';
import SignChip from '@/components/SignChip';
import TableSearch from '@/components/TableSearch';

type SP = { sort?: string; dir?: string; past?: string };

export default async function CompetitionsPage(props: { searchParams: Promise<SP> }) {
  const searchParams = await props.searchParams;
  const user = await requireUser();
  // ברירת מחדל: תחרויות מהיום והלאה, מהקרובה לרחוקה (שעון ישראל; תחרות של כמה ימים מוצגת עד היום האחרון שלה).
  // past=1: רק תחרויות שהסתיימו, מהאחרונה אחורה
  const showPast = searchParams.past === '1';
  const sort = ['name', 'date', 'location'].includes(searchParams.sort ?? '') ? (searchParams.sort as string) : 'date';
  const dir = searchParams.dir === 'asc' || searchParams.dir === 'desc' ? searchParams.dir : showPast && sort === 'date' ? 'desc' : 'asc';
  const today = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }) + 'T00:00:00Z');
  const period = {
    archivedAt: null,
    ...(showPast
      ? { date: { lt: today }, OR: [{ endDate: null }, { endDate: { lt: today } }] }
      : { OR: [{ date: { gte: today } }, { endDate: { gte: today } }] }),
  };
  const comps = await prisma.competition.findMany({ where: period, orderBy: { [sort]: dir }, include: { signatures: { select: { sessionId: true } } } });
  const mine = new Set((await prisma.registration.findMany({ where: { judgeId: user.id }, select: { competitionId: true } })).map((r) => r.competitionId));

  // דוח שופט ראשי נחשב "מולא" ברגע שאוישו תפקידים במפת הבריכה של התחרות
  const staffed = new Map<string, number>();
  if (showPast && comps.length)
    for (const g of await prisma.assignment.groupBy({ by: ['competitionId'], where: { competitionId: { in: comps.map((c) => c.id) } }, _count: { _all: true } }))
      staffed.set(g.competitionId, g._count._all);

  const sortHref = (k: string) => {
    const p = new URLSearchParams();
    if (showPast) p.set('past', '1');
    p.set('sort', k);
    p.set('dir', sort === k && dir === 'asc' ? 'desc' : 'asc');
    return `/competitions?${p.toString()}`;
  };

  return (
    <div className="card">
      <div className="row between" style={{ marginBottom: 14 }}>
        <h2 className="jud-heading h2">{showPast ? 'תחרויות עבר' : 'לוח תחרויות'}</h2>
        <Link href={showPast ? '/competitions' : '/competitions?past=1'} className="jud-btn-ghost" style={{ textDecoration: 'none' }}>
          {showPast ? 'חזרה לתחרויות הקרובות' : 'תחרויות עבר'}
        </Link>
      </div>
      <TableSearch scope="[data-competitions]" placeholder="חיפוש תחרות לפי שם או מיקום" label="חיפוש תחרות" />
      <div className="tblwrap" data-competitions>
        <table className="jud-table cards">
          <thead>
            <tr>
              <th className="jud-mono">מס׳</th>
              <th><Link href={sortHref('name')}>שם התחרות ↕</Link></th>
              <th><Link href={sortHref('date')}>תאריך ↕</Link></th>
              <th><Link href={sortHref('location')}>מיקום ↕</Link></th>
              <th>תקנון</th>
              {showPast && <th>דוח שופט ראשי</th>}
              <th></th>
            </tr>
          </thead>
          <tbody>
            {comps.map((c) => (
              <tr key={c.id} className={signState(c.sessions, c.signatures).signed ? 'signed-row' : undefined} data-search={`${c.name} ${c.location}`}>
                <td className="jud-mono muted">{c.number}</td>
                <td style={{ fontWeight: 600 }}>{c.name} {c.isLeague && <span className="jud-chip chip-tint">תחרות ליגה</span>} <SignChip sign={signState(c.sessions, c.signatures)} /> {mine.has(c.id) && <span className="jud-chip chip-ok">נרשמת</span>}</td>
                <td><DateText date={c.date} end={c.endDate} /></td>
                <td>{c.location}</td>
                <td>{c.statuteUrl ? <a href={c.statuteUrl} target="_blank" rel="noreferrer">תקנון ↗</a> : '—'}</td>
                {showPast && (
                  <td>
                    {staffed.get(c.id) ? (
                      <span className="jud-chip chip-ok" title={`${staffed.get(c.id)} תפקידים אוישו במפת הבריכה`}>✓ מולא</span>
                    ) : (
                      <span className="muted small">לא מולא</span>
                    )}
                  </td>
                )}
                <td>
                  <Link className={!mine.has(c.id) && !competitionPassed(c.date) ? 'jud-btn-primary' : 'jud-btn-ghost'} style={{ textDecoration: 'none', whiteSpace: 'nowrap' }} href={`/competitions/${c.id}`}>
                    {!mine.has(c.id) && !competitionPassed(c.date) ? 'הרשמה ›' : 'לעמוד התחרות ›'}
                  </Link>
                </td>
              </tr>
            ))}
            {comps.length === 0 && <tr><td colSpan={showPast ? 7 : 6} className="muted" style={{ textAlign: 'center', padding: 20 }}>{showPast ? 'אין תחרויות עבר' : 'אין תחרויות קרובות'}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
