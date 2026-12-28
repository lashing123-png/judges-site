import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { canManage, requireUser } from '@/lib/authz';
import Form from '@/components/Form';
import { cancelRegistration, saveRegistration } from '@/actions/competition';
import { competitionEnded, competitionPassed, fullName, lodgingLabel, lodgingNights, lodgingOffered, regCovers, regSessionsLabel, sessionsOf, sortByJudgeName } from '@/lib/utils';
import DateText from '@/components/DateText';
import Phone from '@/components/Phone';
import LodgingField from '@/components/LodgingField';
import SessionsField from '@/components/SessionsField';
import SignupLinkCard from '@/components/SignupLinkCard';
import { signupLinkActive } from '@/lib/signup';

export default async function CompetitionPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const user = await requireUser();
  const comp = await prisma.competition.findUnique({ where: { id: params.id }, include: { headJudges: { include: { judge: true } } } });
  if (!comp) notFound();

  const sessions = sessionsOf(comp.sessions);
  const manage = await canManage(user, comp.id);
  const reg = await prisma.registration.findUnique({ where: { competitionId_judgeId: { competitionId: comp.id, judgeId: user.id } } });
  const passed = competitionPassed(comp.date); // הרישום נסגר אחרי היום הראשון
  const ended = competitionEnded(comp); // אחרי היום האחרון רובריקת הרישום לא מוצגת
  const waiting = manage ? await prisma.pendingSignup.count({ where: { competitionId: comp.id } }) : 0;

  return (
    <div className="stack">
      <Link href="/competitions" className="jud-btn-ghost" style={{ width: 'fit-content' }}>‹ חזרה לרשימת התחרויות</Link>

      <div className="card">
        {comp.number && <div className="jud-mono" style={{ color: 'var(--accent)', fontSize: 13, marginBottom: 4 }}>תחרות מס׳ {comp.number}</div>}
        <h2 className="jud-heading" style={{ fontSize: 22, marginBottom: 10 }}>{comp.name} {comp.isLeague && <span className="jud-chip chip-tint">תחרות ליגה</span>}</h2>
        <div className="row muted" style={{ gap: 18, fontSize: 14 }}>
          <DateText date={comp.date} end={comp.endDate} />
          <span>{comp.location}</span>
          {comp.statuteUrl && <a href={comp.statuteUrl} target="_blank" rel="noreferrer" style={{ fontWeight: 600 }}>לתקנון התחרות ↗</a>}
        </div>
        {manage && (
          <div className="row" style={{ marginTop: 14, gap: 8 }}>
            <Link href={`/head/${comp.id}`} className="jud-btn-ghost sm" style={{ textDecoration: 'none' }}>ניהול שופט ראשי ›</Link>
            <Link href={`/head/${comp.id}#maps`} className="jud-btn-ghost sm" style={{ textDecoration: 'none' }}>מפת בריכה ושיבוץ ›</Link>
            {user.isAdmin && !comp.archivedAt && <Link href={`/admin/competitions?edit=${comp.id}`} className="jud-btn-ghost sm" style={{ textDecoration: 'none' }}>עריכת התחרות ›</Link>}
            {user.isAdmin && !comp.archivedAt && <Link href={`/admin/competitions?edit=${comp.id}#heads`} className="jud-btn-ghost sm" style={{ textDecoration: 'none' }}>בחירת שופטים ראשיים ›</Link>}
            <a href={`/api/export/head-report/${comp.id}`} className="jud-btn-ghost sm" style={{ textDecoration: 'none' }}>הורדת דוח שופט ראשי (Excel)</a>
          </div>
        )}
      </div>

      {manage && waiting > 0 && (
        <div className="notice info">{waiting} הרשמות מהקישור ממתינות לאישור. <Link href={`/head/${comp.id}#pending`}>לרשימת ההמתנה ›</Link></div>
      )}
      {manage && !passed && <SignupLinkCard competitionId={comp.id} token={comp.signupToken} active={signupLinkActive(comp)} />}

      {(comp.announcement || comp.headJudges.length > 0) && (
        <div className="card">
          <h3 className="jud-heading h3" style={{ marginBottom: 10 }}>הודעות ואדמיניסטרציה</h3>
          {comp.announcement && <p className="muted" style={{ fontSize: 13.5, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{comp.announcement}</p>}
          {comp.headJudges.length > 0 && (
            <>
              <h4 className="jud-heading h4" style={{ margin: '14px 0 8px' }}>שופטים ראשיים בתחרות</h4>
              <div className="row" style={{ gap: 18, fontSize: 13.5 }}>
                {sortByJudgeName(comp.headJudges).map((h) => (
                  <span key={h.judgeId}>
                    {fullName(h.judge)}
                    {/* מספרי טלפון נשלחים ללקוח רק למי שמנהל/ת את התחרות (canManage) */}
                    {manage && h.judge.phone && <> — <Phone value={h.judge.phone} /></>}
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {!ended && (
        <div className="card">
          <h3 className="jud-heading h3" style={{ marginBottom: 4 }}>רישום לתחרות</h3>
          {reg && (
            <div className="msg ok" style={{ marginTop: 10 }}>
              את/ה רשום/ה לתחרות זו ({regSessionsLabel(reg.sessions, sessions)}{reg.lodging ? `, עם לינה${reg.lodgingNights.length ? ` (${lodgingLabel(reg)})` : ''}` : ''}).
            </div>
          )}
          {passed ? (
            <p className="muted" style={{ marginTop: 10 }}>התחרות כבר התחילה, הרישום סגור.</p>
          ) : (
            <>
              <Form action={saveRegistration} submit={reg ? 'עדכון רישום' : 'הרשמה לתחרות'} className="stack">
                <input type="hidden" name="competitionId" value={comp.id} />
                <div className="grid2" style={{ marginTop: 14 }}>
                  <div><label className="lbl">שם מלא</label><input className="jud-input" disabled value={fullName(user)} readOnly /></div>
                  <div><label className="lbl">טלפון</label><input className="jud-input jud-mono" disabled value={user.phone} readOnly /></div>
                </div>
                <SessionsField sessions={sessions} isChosen={(id) => (reg ? regCovers(reg.sessions, id) : false)} />
                {lodgingOffered(comp) && (
                  <LodgingField nights={lodgingNights(comp)} needed={reg?.lodging ?? false} chosen={reg?.lodgingNights ?? []} />
                )}
              </Form>
              {reg && (
                <div style={{ marginTop: 10 }}>
                  <Form action={cancelRegistration} submit="ביטול רישום" submitClass="jud-btn-ghost sm danger" confirm="לבטל את הרישום לתחרות? אם שובצת בעמדה, השיבוץ יפונה." inline>
                    <input type="hidden" name="competitionId" value={comp.id} />
                  </Form>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
