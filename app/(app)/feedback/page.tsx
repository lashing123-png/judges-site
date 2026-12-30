import Link from 'next/link';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/authz';
import { canGiveFeedback, feedbackWhere } from '@/lib/feedback';
import DateText from '@/components/DateText';

export default async function FeedbackList() {
  const me = await requireUser();
  if (!(await canGiveFeedback(me))) redirect('/profile');
  const rows = await prisma.traineeFeedback.findMany({
    where: feedbackWhere(me),
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    select: { id: true, traineeName: true, mentorName: true, competition: true, date: true, role: true, sessionNo: true, ready: true },
  });
  return (
    <div className="card">
      <div className="row between" style={{ marginBottom: 10 }}>
        <h2 className="jud-heading h2">משוב חניכה</h2>
        <Link href="/feedback/new" className="jud-btn-primary" style={{ textDecoration: 'none' }}>מילוי משוב חדש</Link>
      </div>
      <p className="small muted" style={{ marginBottom: 12 }}>{me.isAdmin ? 'כל המשובים שמולאו באתר.' : 'המשובים שמילאת. רק את/ה ואדמינים רואים אותם.'}</p>
      {!rows.length ? (
        <div className="muted small">עוד לא מולאו משובים.</div>
      ) : (
        <div className="tblwrap">
          <table className="jud-table cards">
            <thead><tr><th>חניך/ה</th><th>תאריך</th><th>תחרות</th><th>תפקיד</th><th>הצגה מס&apos;</th><th>חונך/ת</th><th>המלצה</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td style={{ fontWeight: 600 }}><Link href={`/feedback/${r.id}`}>{r.traineeName}</Link></td>
                  <td><DateText date={r.date} /></td>
                  <td>{r.competition}</td>
                  <td>{r.role}</td>
                  <td>{r.sessionNo}</td>
                  <td>{r.mentorName}</td>
                  <td><span className={`jud-chip ${r.ready ? 'chip-ok' : 'chip-accent'}`}>{r.ready ? 'מוכן/ה לשיפוט עצמאי' : 'הצגת חניכה נוספת'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
