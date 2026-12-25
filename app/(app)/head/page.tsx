import Link from 'next/link';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { requireUser, managedCompetitionIds, managesAll, viewableWhere } from '@/lib/authz';
import DateText from '@/components/DateText';
import SignChip from '@/components/SignChip';
import { signState } from '@/lib/utils';

export default async function HeadIndex() {
  const user = await requireUser();
  const [ids, comps] = await Promise.all([
    managedCompetitionIds(user),
    prisma.competition.findMany({ where: { AND: [{ archivedAt: null }, viewableWhere(user)] }, orderBy: { date: 'asc' }, include: { signatures: { select: { sessionId: true } } } }),
  ]);
  const managed = new Set(ids);
  if (comps.length === 0 && managesAll(user)) return <div className="card muted">אין תחרויות להצגה.</div>;
  if (comps.length === 0)
    return (
      <div className="notice lock">
        <div>
          <div style={{ fontWeight: 700, color: 'var(--lock)', marginBottom: 4 }}>עמוד זה מיועד למנהלי מערכת ולשופטים ראשיים</div>
          <div className="muted" style={{ fontSize: 13.5 }}>אם אמורה להיות לך גישה, יש לפנות למנהל/ת המערכת לסימון "שופט ראשי" בכרטיס שלך, או לשיוך כשופט/ת ראשי/ת לתחרות.</div>
        </div>
      </div>
    );
  if (comps.length === 1) redirect(`/head/${comps[0].id}`);
  return (
    <div className="card">
      <h2 className="jud-heading h2" style={{ marginBottom: 12 }}>בחירת תחרות</h2>
      <div className="stack" style={{ gap: 8 }}>
        {comps.map((c) => (
          <Link key={c.id} href={`/head/${c.id}`} className={`person ${signState(c.sessions, c.signatures).signed ? 'signed-row' : ''}`}>
            <span style={{ fontWeight: 600 }}>{c.name}</span> {c.isLeague && <span className="jud-chip chip-tint">תחרות ליגה</span>} <SignChip sign={signState(c.sessions, c.signatures)} /> {!managed.has(c.id) && <span className="jud-chip chip-lock">צפייה בלבד</span>}
            <DateText className="jud-mono muted" date={c.date} end={c.endDate} />
          </Link>
        ))}
      </div>
    </div>
  );
}
