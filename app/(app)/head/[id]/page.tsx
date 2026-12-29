import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { requireUser, canManage, canView } from '@/lib/authz';
import { layoutForCompetition } from '@/lib/layouts';
import { compareNames, competitionDays, fullName, fmtDateTime, iso, lodgingLabel, regCovers, regSessionsLabel, sessionFilter, sessionsOf, signState, sortByName, WHOLE_COMPETITION } from '@/lib/utils';
import { isOffMap, isTraineeRole, parseExperienceRoles, trainingLabel, volunteerName } from '@/lib/constants';
import Form from '@/components/Form';
import DateText from '@/components/DateText';
import SessionMap, { type JudgeStats } from '@/components/SessionMap';
import { PersonField } from '@/components/ClubSelect';
import JudgeSelect from '@/components/JudgeSelect';
import TableSearch from '@/components/TableSearch';
import Phone from '@/components/Phone';
import JudgeName from '@/components/JudgeName';
import SignChip from '@/components/SignChip';
import SignaturePad from '@/components/SignaturePad';
import { removeSignature } from '@/actions/signature';
import JudgeSpots from '@/components/JudgeSpots';
import LodgingMarks from '@/components/LodgingMarks';
import { photoSrc } from '@/lib/photo';
import { approveSignup, rejectSignup } from '@/actions/signup';
import { samePhone } from '@/lib/signup';
import { addNote, addOffMapRole, addWalkIn, clearSessionAssignments, removeFromSession, removeOffMapRole, setCompetitionLayout, toggleLeague, toggleNoShow } from '@/actions/head';

export default async function HeadCompetitionPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ day?: string; session?: string; lodging?: string }> }) {
  const params = await props.params;
  const user = await requireUser();
  // בדיקת הרשאה בשרת: ניהול לאדמין ולשופט/ת ראשי/ת של התחרות. שאר השופטים הראשיים: צפייה בלבד,
  // בלי טפסים, טלפונים, בקשות הרשמה ודוחות (וכל פעולה נבדקת שוב בשרת ב-assertManage)
  const manage = await canManage(user, params.id);
  if (!manage && !(await canView(user, params.id))) redirect('/head');

  const comp = await prisma.competition.findUnique({ where: { id: params.id } });
  if (!comp) notFound();

  const layout = await layoutForCompetition(comp.poolLayoutId);
  const sessions = sessionsOf(comp.sessions);
  const search = await props.searchParams;
  const filter = sessionFilter(comp, search);
  const filterQs = (day?: string, session?: string) => {
    const q = new URLSearchParams({ ...(day && { day }), ...(session && { session }) }).toString();
    return q && `?${q}`;
  };
  const filterRow = (label: string, items: { key: string; label: string; on: boolean; qs: string }[]) => (
    <div role="group" aria-label={label} style={{ marginBottom: 10 }}>
      <div className="lbl">{label}</div>
      <div className="subtabs">
        {items.map((x) => (
          <Link key={x.key} href={`/head/${comp.id}${x.qs}`} scroll={false} className={`subtab ${x.on ? 'on' : ''}`} aria-current={x.on ? 'true' : undefined} style={{ textDecoration: 'none' }}>{x.label}</Link>
        ))}
      </div>
    </div>
  );
  const [regs, assigns, notes, candidates, layouts, pending] = await Promise.all([
    prisma.registration.findMany({ where: { competitionId: comp.id }, include: { judge: true } }),
    prisma.assignment.findMany({ where: { competitionId: comp.id }, include: { judge: true } }),
    prisma.note.findMany({ where: { competitionId: comp.id }, include: { author: true }, orderBy: { createdAt: 'desc' } }),
    prisma.user.findMany({ where: { status: 'ACTIVE' } }).then(sortByName),
    prisma.poolLayout.findMany({ select: { id: true, name: true, laneCount: true }, orderBy: { laneCount: 'asc' } }),
    prisma.pendingSignup.findMany({ where: { competitionId: comp.id }, orderBy: { createdAt: 'asc' } }),
  ]);
  // תמונת החתימה נטענת רק למי שמנהל/ת את התחרות. בצפייה בלבד: שם ומועד
  const signatures = await prisma.reportSignature.findMany({ where: { competitionId: comp.id }, orderBy: { signedAt: 'asc' }, select: { id: true, sessionId: true, signerId: true, signerName: true, signedAt: true, data: manage } });
  const sign = signState(comp.sessions, signatures);
  const signaturesOf = (sessionId: string) => signatures.filter((x) => x.sessionId === sessionId);
  // החתימות הקיימות, וחלון חתימה למי שעוד לא חתם/ה. בהצגה החלון נפתח בלחיצה, כדי שלא יפריע לגלילה בטלפון
  const signBox = (sessionId: string, submit: string) => {
    const list = signaturesOf(sessionId);
    const pad = manage && !list.some((x) => x.signerId === user.id) && <SignaturePad competitionId={comp.id} sessionId={sessionId} submit={submit} name={fullName(user)} />;
    return (
      <>
        {list.map((x) => (
          <div key={x.id} className="note-item">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {x.data && <img className="sign-img" src={`data:image/png;base64,${Buffer.from(x.data).toString('base64')}`} alt={`החתימה של ${x.signerName}`} />}
            <div className="row" style={{ gap: 10, marginTop: 6 }}>
              <span><b>{x.signerName}</b> · <span className="jud-mono small muted">{x.signedAt.toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' })}</span></span>
              {manage && (user.isAdmin || x.signerId === user.id) && (
                <Form action={removeSignature} submit="ביטול החתימה" submitClass="jud-btn-ghost sm danger" confirm={`לבטל את החתימה של ${x.signerName}?`} inline>
                  <input type="hidden" name="competitionId" value={comp.id} />
                  <input type="hidden" name="signatureId" value={x.id} />
                </Form>
              )}
            </div>
          </div>
        ))}
        {pad && (sessionId === WHOLE_COMPETITION.id ? pad : <details className="sign-open"><summary>פתיחת חלון חתימה</summary>{pad}</details>)}
      </>
    );
  };
  const regIds = new Set(regs.map((r) => r.judgeId));

  // נתונים להמלצות שיבוץ: הסמכות מכרטיס השופט/ת, ומספר הפעמים ותאריך אחרון בכל תפקיד (היסטוריה + שיבוצים באתר)
  const judgeIds = [...regIds];
  const [histGroups, pastAssigns] = judgeIds.length
    ? await Promise.all([
        prisma.judgingHistory.groupBy({ by: ['judgeId', 'role'], where: { judgeId: { in: judgeIds } }, _sum: { sessions: true }, _max: { date: true } }),
        prisma.assignment.findMany({
          where: { judgeId: { in: judgeIds }, NOT: { competitionId: comp.id } },
          select: { judgeId: true, role: true, competition: { select: { date: true } } },
        }),
      ])
    : [[], []];
  const photos = new Map(
    (await prisma.userPhoto.findMany({ where: { userId: { in: judgeIds } }, select: { userId: true, updatedAt: true } })).map((p) => [p.userId, photoSrc(p)]),
  );
  const stats: Record<string, JudgeStats> = {};
  for (const r of regs) stats[r.judgeId] = { certs: parseExperienceRoles(r.judge.roleExperience), roles: {} };
  const bump = (judgeId: string | null, role: string, n: number, date: Date | null) => {
    const s = judgeId ? stats[judgeId] : undefined;
    if (!s) return;
    const cur = (s.roles[role] ??= { count: 0, last: '' });
    cur.count += n;
    const d = date ? iso(date) : '';
    if (d > cur.last) cur.last = d;
  };
  for (const g of histGroups) bump(g.judgeId, g.role, g._sum.sessions ?? 0, g._max.date);
  for (const a of pastAssigns) bump(a.judgeId, a.role, 1, a.competition.date);
  const byName = (a: (typeof regs)[number], b: (typeof regs)[number]) => compareNames(a.judge, b.judge);

  type Assigned = Record<string, { initials: string; name: string; judgeId: string | null; role: string; volunteerClub?: string }>;
  // טבלת נוכחות לכל הצגה, עם עמודת שיבוץ במפה
  const attendance = (list: typeof regs, sessAssigns: typeof assigns, s: { id: string; label: string }, assigned: Assigned) => (
    <div className="tblwrap" data-attendance>
      <table className="jud-table cards">
        <thead><tr><th>שם</th>{manage && <th>טלפון</th>}<th>לינה</th><th>שיבוץ</th>{manage && <th>נוכחות</th>}</tr></thead>
        <tbody>
          {list.map((r) => {
            const others = sessions.filter((x) => x.id !== s.id && regCovers(r.sessions, x.id)).length;
            const spots = sessAssigns.filter((x) => x.judgeId === r.judgeId);
            const training = trainingLabel(parseExperienceRoles(r.judge.roleExperience));
            const trainee = spots.some((x) => isTraineeRole(x.role));
            return (
              <tr key={r.id} data-search={`${fullName(r.judge)} ${r.judge.club}`} style={{ opacity: r.noShow ? 0.5 : 1 }}>
                <td>
                  <span className={trainee ? 'trainee-name' : spots.length ? 'assigned-badge' : undefined}><JudgeName name={fullName(r.judge)} src={photos.get(r.judgeId) ?? null} /></span> {training && <span className="jud-chip chip-trainee">{training}</span>} {r.walkIn && <span className="jud-chip chip-accent">הצטרפ/ה במקום</span>} {r.viaLink && <span className="jud-chip chip-tint">נרשם/ה בקישור</span>} {r.noShow && <span className="jud-chip chip-lock">לא הגיע/ה</span>}
                </td>
                {manage && <td><Phone value={r.judge.phone} /></td>}
                <td>{r.lodging ? <span className="jud-chip chip-ok">{lodgingLabel(r)}</span> : '—'}</td>
                <td className="small">{spots.length ? spots.map((x) => <div key={x.id} className={isTraineeRole(x.role) ? 'trainee-name' : 'assigned-name'}>{x.positionLabel}</div>) : '— טרם שובץ —'}
                  {manage && layout && !r.noShow && (
                    <div><JudgeSpots competitionId={comp.id} sessionId={s.id} title={s.label} judge={{ id: r.judgeId, name: fullName(r.judge) }} positions={layout.positions} assigned={assigned} certs={stats[r.judgeId]?.certs ?? []} /></div>
                  )}
                </td>
                {manage && <td>
                  <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                    <Form action={toggleNoShow} submit={r.noShow ? 'סימון כהגיע/ה' : 'לא הגיע/ה'} submitClass="jud-btn-ghost sm" inline>
                      <input type="hidden" name="competitionId" value={comp.id} />
                      <input type="hidden" name="judgeId" value={r.judgeId} />
                    </Form>
                    <Form
                      action={removeFromSession}
                      submit={sessions.length > 0 ? 'הסרה מההצגה' : 'מחיקה'}
                      submitClass="jud-btn-ghost sm danger"
                      confirm={
                        others > 0
                          ? `להסיר את ${fullName(r.judge)} מההצגה "${s.label}" בלבד? ההרשמה והשיבוצים בשאר ההצגות (${others}) יישארו.`
                          : `${sessions.length > 0 ? 'זו ההצגה היחידה שנותרה בהרשמה. ' : ''}להסיר את ${fullName(r.judge)} מהתחרות? השיבוצים שלו/ה במפה יפונו.`
                      }
                      inline
                    >
                      <input type="hidden" name="sessionId" value={s.id} />
                      <input type="hidden" name="competitionId" value={comp.id} />
                      <input type="hidden" name="judgeId" value={r.judgeId} />
                    </Form>
                  </div>
                </td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  // הצעה לשופט/ת המתאים/ה לבקשה ממתינה: אותו מייל, אותו טלפון או אותו שם (רק אם יש התאמה אחת)
  const suggest = (p: (typeof pending)[number]) => {
    const tests = [
      (j: (typeof candidates)[number]) => j.email === p.email,
      (j: (typeof candidates)[number]) => samePhone(j.phone, p.phone),
      (j: (typeof candidates)[number]) => fullName(j) === fullName(p),
    ];
    for (const t of tests) {
      const hit = candidates.filter(t);
      if (hit.length === 1) return hit[0].id;
    }
    return '';
  };

  return (
    <div className="stack">
      <div className="card">
        <div className="row between">
          <div>
            <h2 className="jud-heading h2">דוח שופט ראשי: {comp.name}</h2>
            <SignChip sign={sign} />
            <div className="muted small"><DateText date={comp.date} end={comp.endDate} /> · {comp.location}</div>
            {manage ? <Form action={toggleLeague} submit={`${comp.isLeague ? '☑' : '☐'} ליגה (לטובת החזרי נסיעות)`} submitClass={`jud-btn-ghost sm ${comp.isLeague ? 'on' : ''}`} className="league-toggle" inline>
              <input type="hidden" name="competitionId" value={comp.id} />
            </Form> : comp.isLeague && <span className="jud-chip chip-tint">תחרות ליגה</span>}
          </div>
          <div className="row" style={{ gap: 8 }}>
            <a href="#maps" className="jud-btn-primary" style={{ textDecoration: 'none' }}>למפת הבריכה ↓</a>
            {manage && <a href={`/api/export/head-report/${comp.id}`} className="jud-btn-ghost" style={{ textDecoration: 'none' }}>הורדת הדוח (Excel)</a>}
            <Link href="/head" className="jud-btn-ghost">החלפת תחרות</Link>
          </div>
        </div>
      </div>

      {!manage && (
        <div className="notice info" id="view-only" style={{ display: 'block' }}>
          <strong>צפייה בלבד.</strong> לתחרות הזאת שובצו שופטים ראשיים אחרים, ורק הם ומנהלי המערכת יכולים לשנות בה.
        </div>
      )}

      {manage && pending.length > 0 && (
        <div className="card" id="pending" style={{ scrollMarginTop: 16 }}>
          <h3 className="jud-heading h3" style={{ marginBottom: 4 }}>הרשמות מהקישור שממתינות לאישור ({pending.length})</h3>
          <p className="small muted" style={{ marginBottom: 12 }}>
            המייל והטלפון שהוזנו לא תואמים יחד לשופט/ת באתר. יש לוודא מי נרשם/ה, לבחור את השופט/ת המתאים/ה ולאשר. למי שאין חשבון באתר, מנהל/ת המערכת צריך/ה ליצור אחד קודם.
          </p>
          <div className="stack" style={{ gap: 12 }}>
            {pending.map((p) => (
              <div key={p.id} className="note-item">
                <div style={{ fontWeight: 600 }}>{fullName(p)}</div>
                <div className="row small" style={{ gap: 14, marginBottom: 8 }}>
                  <span dir="ltr">{p.email}</span>
                  <Phone value={p.phone} />
                  <span>{regSessionsLabel(p.sessions, sessions)}</span>
                  <span>לינה: {lodgingLabel(p)}</span>
                </div>
                <div className="row end" style={{ gap: 8 }}>
                  <Form action={approveSignup} submit="אישור" className="row end">
                    <input type="hidden" name="competitionId" value={comp.id} />
                    <input type="hidden" name="signupId" value={p.id} />
                    <div style={{ minWidth: 220 }}>
                      <JudgeSelect name="judgeId" required initial={suggest(p)} judges={candidates.map((j) => ({ id: j.id, name: fullName(j), extra: j.club, note: regIds.has(j.id) ? ' (רשום/ה)' : '' }))} />
                    </div>
                  </Form>
                  <Form action={rejectSignup} submit="דחייה" submitClass="jud-btn-ghost sm danger" confirm={`לדחות ולמחוק את הבקשה של ${fullName(p)}?`} inline>
                    <input type="hidden" name="competitionId" value={comp.id} />
                    <input type="hidden" name="signupId" value={p.id} />
                  </Form>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {user.isAdmin && competitionDays(comp) >= 2 && regs.length > 0 && (
        <details className="card" id="lodging" style={{ scrollMarginTop: 16 }} open={!!search.lodging}>
          <summary style={{ cursor: 'pointer' }}><h3 className="jud-heading h3" style={{ display: 'inline' }}>מי קיבל/ה לינה ({regs.filter((r) => r.lodging && !r.noShow).length})</h3></summary>
          <p className="small muted" style={{ margin: '8px 0 12px' }}>
            לטובת החזרי נסיעות, ומוצג לאדמינים בלבד. מי שמסומן/ת מקבל/ת החזר רק על הדרך הלוך ביום הראשון ועל הדרך חזור ביום האחרון. מי שביקש/ה לינה בהרשמה כבר מסומן/ת.
          </p>
          <LodgingMarks
            competitionId={comp.id}
            judges={regs.filter((r) => !r.noShow).sort((a, b) => compareNames(a.judge, b.judge)).map((r) => ({ id: r.judgeId, name: fullName(r.judge), club: r.judge.club, lodged: r.lodging, nights: r.lodgingNights.length ? lodgingLabel(r) : '' }))}
          />
        </details>
      )}

      <div className="card">
        <h3 className="jud-heading h3" style={{ marginBottom: 4 }}>הערות שופט ראשי: מצב בריכה והתנהלות התחרות</h3>
        <p className="small muted" style={{ marginBottom: 12 }}>יומן הערות משותף לצוות השיפוט לאורך יום התחרות (טמפרטורת מים, עיכובים, תקלות וכד׳).</p>
        {manage && <Form action={addNote} submit="הוספת הערה" className="stack" resetOnOk>
          <input type="hidden" name="competitionId" value={comp.id} />
          <textarea className="jud-input" name="text" rows={2} required maxLength={2000} placeholder="לדוגמה: טמפרטורת מים 27 מעלות, עיכוב 10 דק׳ בתחילת ההצגה..." />
        </Form>}
        <div className="stack" style={{ gap: 8, marginTop: 14 }}>
          {notes.length === 0 && <div className="small muted">אין עדיין הערות לתחרות זו.</div>}
          {notes.map((n) => (
            <div key={n.id} className="note-item">
              <div className="jud-mono muted" style={{ fontSize: 11.5, marginBottom: 2 }}>{n.createdAt.toLocaleString('he-IL')} · {fullName(n.author)}</div>
              <div style={{ whiteSpace: 'pre-wrap' }}>{n.text}</div>
            </div>
          ))}
        </div>
      </div>

      {manage && <div className="card">
        <h3 className="jud-heading h3" style={{ marginBottom: 4 }}>הוספת שופט/ת שהגיע/ה ללא רישום מראש</h3>
        <p className="small muted" style={{ marginBottom: 12 }}>מיועד לשופטים שהגיעו בפועל לתחרות אך לא נרשמו דרך עמוד התחרות.</p>
        <Form action={addWalkIn} submit="הוספה לתחרות" className="row end" resetOnOk>
          <input type="hidden" name="competitionId" value={comp.id} />
          <div style={{ minWidth: 220 }}>
            <label className="lbl">שופט/ת</label>
            <JudgeSelect name="judgeId" required judges={candidates.map((j) => ({ id: j.id, name: fullName(j), extra: j.club, note: regIds.has(j.id) ? ' (רשום/ה)' : '' }))} />
          </div>
          {sessions.length > 0 ? (
            <div>
              <div className="lbl">הצגות</div>
              <div className="row" style={{ gap: 8 }}>
                {sessions.map((s) => (
                  <label key={s.id} className="opt"><input type="checkbox" name="sessions" value={s.id} /> {s.label}</label>
                ))}
              </div>
            </div>
          ) : (
            <div className="small muted">התחרות לא חולקה להצגות: השופט/ת יתווסף/תתווסף לכל התחרות.</div>
          )}
        </Form>
      </div>}

      {regs.length > 0 && (
        <div className="card">
          <h3 className="jud-heading h3" style={{ marginBottom: 8 }}>חיפוש שופט/ת בטבלאות הנוכחות</h3>
          <TableSearch scope="[data-attendance]" />
        </div>
      )}

      <div className="card" id="maps" style={{ scrollMarginTop: 16 }}>
        <h3 className="jud-heading h3" style={{ marginBottom: 4 }}>מפת הבריכה</h3>
        <p className="small muted" style={{ marginBottom: 12 }}>
          {manage && 'בחרו את המפה לפי מספר המסלולים בבריכה. '}{sessions.length > 0 ? 'המפה תוצג לכל הצגה בנפרד' : 'התחרות לא חולקה להצגות, ולכן יש מפה אחת לכל התחרות'}{manage ? ', וממלאים אותה בלחיצה על עמדה.' : `.${layout ? ` המפה שנבחרה: ${layout.name}.` : ''}`}
        </p>
        {manage && layouts.length > 0 && (
          <Form action={setCompetitionLayout} submit="בחירת מפה" submitClass="jud-btn-ghost" className="row end">
            <input type="hidden" name="competitionId" value={comp.id} />
            <select key={layout?.id} className="jud-input" style={{ width: 'auto' }} name="poolLayoutId" defaultValue={layout?.id} aria-label="מפת בריכה">
              {layouts.map((l) => (<option key={l.id} value={l.id}>{l.name}</option>))}
            </select>
          </Form>
        )}
      </div>

      {sessions.length > 1 && (
        <div className="card" id="days" style={{ scrollMarginTop: 16 }}>
          <div className="row between" style={{ marginBottom: 10 }}>
            <h3 className="jud-heading h3">סינון לפי יום והצגה</h3>
            {manage && (filter.session || filter.day) && (
              <a href={`/api/export/head-report/${comp.id}${filterQs(filter.day?.id, filter.session?.id)}`} className="jud-btn-ghost sm" style={{ textDecoration: 'none' }}>הורדת הדוח: {(filter.session ?? filter.day)!.label} (Excel)</a>
            )}
          </div>
          {filter.days.length > 1 &&
            filterRow('יום', [
              { key: 'all', label: 'כל הימים', on: !filter.day, qs: '' },
              ...filter.days.map((d) => ({ key: d.id, label: d.label, on: d.id === filter.day?.id, qs: filterQs(d.id) })),
            ])}
          {filterRow('הצגה', [
            { key: 'all', label: 'כל ההצגות', on: !filter.session, qs: filter.days.length > 1 ? filterQs(filter.day?.id) : '' },
            ...filter.inDay.map((s) => ({ key: s.id, label: s.label, on: s.id === filter.session?.id, qs: filterQs(s.day, s.id) })),
          ])}
          <p className="small muted" role="status">
            {filter.sessions.length < sessions.length ? `${filter.sessions.length === 1 ? 'מוצגת הצגה אחת' : `מוצגות ${filter.sessions.length}`} מתוך ${sessions.length} הצגות.` : `מוצגות כל ${sessions.length} ההצגות.`}
          </p>
        </div>
      )}

      {filter.sessions.map((s) => {
        const inSession = regs.filter((r) => regCovers(r.sessions, s.id)).sort(byName);
        const sessAssigns = assigns.filter((a) => a.sessionId === s.id);
        const assigned: Assigned = {};
        sessAssigns.forEach((a) => {
          assigned[a.positionId] = !a.judge
            ? { initials: 'מת', name: volunteerName(a.volunteerClub), judgeId: null, role: a.role, volunteerClub: a.volunteerClub }
            : { initials: `${a.judge.firstName[0] ?? '?'}${a.judge.lastName[0] ?? '?'}`, name: fullName(a.judge), judgeId: a.judgeId, role: a.role };
        });
        const offMap = sessAssigns.filter((a) => isOffMap(a.positionId)).sort((a, b) => a.positionLabel.localeCompare(b.positionLabel, 'he'));
        const present = inSession.filter((r) => !r.noShow).map((r) => ({ id: r.judgeId, name: fullName(r.judge), club: r.judge.club }));
        return (
          <div key={s.id} className="card">
            <h3 className="jud-heading h3" style={{ marginBottom: 12 }}>
              {/* הצגות מהאיגוד (isr-) כבר כוללות יום ושעה בשם */}
              {s.label} {s.datetime && !s.id.startsWith('isr-') && <span className="small muted jud-mono" style={{ fontWeight: 400 }}>{fmtDateTime(s.datetime)}</span>}
            </h3>
            <h4 className="jud-heading h4" style={{ margin: '0 0 10px' }}>{sessions.length > 0 ? 'נוכחות בהצגה זו' : `שופטים רשומים לתחרות (${regs.length})`}</h4>
            {inSession.length === 0 ? <div className="muted">{sessions.length > 0 ? 'אין שופטים רשומים להצגה זו.' : 'אין עדיין שופטים רשומים.'}</div> : attendance(inSession, sessAssigns, s, assigned)}
            <h4 className="jud-heading h4" style={{ margin: '18px 0 10px' }}>שיבוץ במפה</h4>
            {layout ? (
              <SessionMap competitionId={comp.id} sessionId={s.id} title={s.label} positions={layout.positions} laneCount={layout.laneCount} assigned={assigned} present={manage ? present : []} stats={manage ? stats : {}} readOnly={!manage} />
            ) : (
              <div className="notice lock">אין תבנית מפת בריכה מוגדרת. יש לפנות למנהל/ת המערכת.</div>
            )}
            {(manage || offMap.length > 0) && <h4 className="jud-heading h4" style={{ margin: '18px 0 4px' }}>תפקידים שלא במפה</h4>}
            {manage && <p className="small muted" style={{ marginBottom: 10 }}>לכל תפקיד שאין לו עמדה במפה, למשל כרוז/ת או מזכירות.</p>}
            {offMap.length > 0 && (
              <div className="stack" style={{ gap: 6, marginBottom: 12 }}>
                {offMap.map((a) => (
                  <div key={a.id} className="note-item row between" style={{ gap: 8 }}>
                    <span><b>{a.positionLabel}</b>: <span className={isTraineeRole(a.role) ? 'trainee-name' : 'assigned-name'}>{a.judge ? fullName(a.judge) : volunteerName(a.volunteerClub)}</span></span>
                    {manage && <Form action={removeOffMapRole} submit="הסרה" submitClass="jud-btn-ghost sm danger" inline>
                      <input type="hidden" name="competitionId" value={comp.id} />
                      <input type="hidden" name="sessionId" value={s.id} />
                      <input type="hidden" name="positionId" value={a.positionId} />
                    </Form>}
                  </div>
                ))}
              </div>
            )}
            {manage && <Form action={addOffMapRole} submit="הוספת תפקיד" submitClass="jud-btn-ghost" className="row end" resetOnOk>
              <input type="hidden" name="competitionId" value={comp.id} />
              <input type="hidden" name="sessionId" value={s.id} />
              <div style={{ minWidth: 200 }}>
                <label className="lbl" htmlFor={`role-${s.id}`}>שם התפקיד</label>
                <input id={`role-${s.id}`} className="jud-input" name="label" required maxLength={60} />
              </div>
              <div style={{ minWidth: 220 }}>
                <label className="lbl">שופט/ת</label>
                <PersonField judges={present.map((j) => ({ id: j.id, name: j.name, extra: j.club }))} />
              </div>
            </Form>}
            {manage && sessAssigns.length > 0 && (
              <div className="row" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
                <Form
                  action={clearSessionAssignments}
                  submit={`ניקוי שיבוצים (${sessAssigns.length})`}
                  submitClass="jud-btn-ghost sm danger"
                  confirm={`לנקות את כל ${sessAssigns.length} השיבוצים של "${s.label}", כולל תפקידים שלא במפה? ההרשמות והנוכחות לא ישתנו.`}
                  inline
                >
                  <input type="hidden" name="competitionId" value={comp.id} />
                  <input type="hidden" name="sessionId" value={s.id} />
                </Form>
              </div>
            )}
            {sessions.length > 1 && (manage || signaturesOf(s.id).length > 0) && (
              <div data-sign={s.id}>
                <h4 className="jud-heading h4" style={{ margin: '18px 0 8px' }}>חתימה על ההצגה {signaturesOf(s.id).length > 0 && <span className="jud-chip chip-signed">✓ נחתמה</span>}</h4>
                <div className="stack" style={{ gap: 12 }}>{signBox(s.id, 'חתימה על ההצגה')}</div>
              </div>
            )}
          </div>
        );
      })}

      {(manage || signatures.length > 0) && (
        <div className="card" id="sign" style={{ scrollMarginTop: 16 }}>
          <h3 className="jud-heading h3" style={{ marginBottom: 4 }}>חתימה דיגיטלית על הדוח</h3>
          <p className="small muted" style={{ marginBottom: 12 }}>{sessions.length > 1
              ? `חתימה אחת כאן היא על הדוח של כל התחרות. אפשר גם לחתום בכל הצגה בנפרד${sign.done ? ` (נחתמו ${sign.done} מתוך ${sign.total})` : ''}. התחרות מסומנת בירוק בלוח התחרויות אחרי חתימה כאן, או אחרי שכל ההצגות נחתמו.`
              : 'החתימה היא על הדוח של כל התחרות. תחרות שנחתמה מסומנת בירוק בלוח התחרויות.'}</p>
          <div className="stack" style={{ gap: 12 }}>
            {signBox(WHOLE_COMPETITION.id, 'חתימה על הדוח')}
          </div>
        </div>
      )}
    </div>
  );
}
