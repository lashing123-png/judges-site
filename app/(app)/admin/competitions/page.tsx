import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { requireAdminPage } from '@/lib/authz';
import Form from '@/components/Form';
import DateText from '@/components/DateText';
import CompetitionForm from '@/components/CompetitionForm';
import { archiveEndedCompetitions, deleteCompetition, restoreArchivedCompetitions, unhideIsrCompetition } from '@/actions/admin';
import { syncIsrNow } from '@/actions/isrSync';
import { hasHeadProfile } from '@/lib/constants';
import { competitionEnded, fullName, iso, sessionsOf, sortByJudgeName, sortByName } from '@/lib/utils';

export default async function AdminCompetitions(props: { searchParams: Promise<{ edit?: string }> }) {
  const searchParams = await props.searchParams;
  await requireAdminPage();
  const [allComps, judges, layouts, lastSync, hidden] = await Promise.all([
    prisma.competition.findMany({ orderBy: { date: 'asc' }, include: { poolLayout: true, headJudges: { include: { judge: true } } } }),
    prisma.user.findMany({ where: { status: 'ACTIVE' } }).then(sortByName),
    prisma.poolLayout.findMany({ orderBy: { name: 'asc' } }),
    prisma.auditLog.findFirst({ where: { action: 'סנכרון תחרויות מאתר האיגוד' }, orderBy: { createdAt: 'desc' } }),
    prisma.isrIgnoredCompetition.findMany({ orderBy: { date: 'asc' } }),
  ]);
  const comps = allComps.filter((c) => !c.archivedAt);
  const archived = allComps.filter((c) => c.archivedAt).reverse();
  const ended = comps.filter((c) => competitionEnded(c)).length;
  const editing = searchParams.edit === 'new' ? 'new' : comps.find((c) => c.id === searchParams.edit) ?? null;
  const initial =
    editing === 'new'
      ? { number: '', name: '', date: '', location: '', statuteUrl: '', announcement: '', poolLayoutId: '', sessions: [], headJudgeIds: [] as string[] }
      : editing
        ? {
            id: editing.id,
            number: editing.number,
            name: editing.name,
            date: iso(editing.date),
            location: editing.location,
            statuteUrl: editing.statuteUrl,
            announcement: editing.announcement,
            poolLayoutId: editing.poolLayoutId ?? '',
            sessions: sessionsOf(editing.sessions),
            headJudgeIds: editing.headJudges.map((h) => h.judgeId),
          }
        : null;

  // עריכה: מסך נפרד לכל תחרות, בלי הרשימה
  if (initial)
    return (
      <div className="card" key={editing === 'new' ? 'new' : (editing as { id: string }).id}>
        <div className="row between" style={{ marginBottom: 14 }}>
          <h3 className="jud-heading h3">{initial.id ? `עריכת ${initial.name}` : 'תחרות חדשה'}</h3>
          <Link href="/admin/competitions" className="jud-btn-ghost sm" style={{ textDecoration: 'none' }}>‹ חזרה לכל התחרויות</Link>
        </div>
        <CompetitionForm
          initial={initial}
          // רק מי שמסומן/ת בכרטיס כשופט ראשי (ליגה עד בינ"ל). מי שכבר שובץ/ה לתחרות נשאר/ת ברשימה, כדי ששמירה לא תסיר אותו/ה בשקט
          judges={judges.filter((j) => hasHeadProfile(j.roleExperience) || initial.headJudgeIds.includes(j.id)).map((j) => ({ id: j.id, name: fullName(j) }))}
          layouts={layouts.map((l) => ({ id: l.id, name: l.name, laneCount: l.laneCount }))}
        />
      </div>
    );

  return (
    <div className="stack">
      <div className="card">
        <div className="row between" style={{ marginBottom: 12 }}>
          <h2 className="jud-heading h2">ניהול תחרויות</h2>
          <div className="row" style={{ gap: 8 }}>
            {ended > 0 && (
              <Form
                action={archiveEndedCompetitions}
                submit={`ניקוי תחרויות שהתקיימו (${ended})`}
                submitClass="jud-btn-ghost"
                confirm={`לנקות ${ended} תחרויות שהתקיימו? הן יוסתרו מכל הרשימות באתר, אבל ההרשמות, השיבוצים, ההערות והספירות בדוחות יישמרו. אפשר להחזיר אותן מתחתית העמוד.`}
                inline
              />
            )}
            <Link href="/admin/competitions?edit=new" className="jud-btn-primary" style={{ textDecoration: 'none' }}>+ תחרות חדשה</Link>
          </div>
        </div>
        <div className="row between" style={{ marginBottom: 12, alignItems: 'flex-start' }}>
          <p className="small muted" style={{ flex: '1 1 300px' }}>
            תחרויות השחייה (בלי מים פתוחים, שחייה אמנותית ומאסטרס) מתעדכנות אוטומטית כל יום מ<a href="https://isr.org.il/Competitions.ASP" target="_blank" rel="noreferrer">אתר איגוד השחייה</a>.
            שם, תאריך, מקום וקובץ המידע נלקחים מהאיגוד ומתעדכנים לפיו; תבנית מפה ושופטים ראשיים נשארים כפי שהוגדרו כאן.
            מחיקת תחרות מהאיגוד מסתירה אותה מהסנכרון (למשל רשומה כפולה), ואפשר להחזיר אותה מהרשימה שבתחתית העמוד.
            {lastSync && <> סנכרון אחרון: {lastSync.createdAt.toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' })} ({lastSync.detail}).</>}
          </p>
          <Form action={syncIsrNow} submit="סנכרון עכשיו מאתר האיגוד" submitClass="jud-btn-ghost sm" inline />
        </div>
        <div className="tblwrap">
          <table className="jud-table cards">
            <thead><tr><th>מס׳</th><th>שם</th><th>תאריך</th><th>הצגות</th><th>תבנית</th><th>שופטים ראשיים</th><th></th></tr></thead>
            <tbody>
              {comps.length === 0 && <tr><td colSpan={7} className="muted" style={{ textAlign: 'center', padding: 16 }}>אין תחרויות</td></tr>}
              {comps.map((c) => (
                <tr key={c.id}>
                  <td className="jud-mono muted">{c.number}</td>
                  <td style={{ fontWeight: 600 }}>{c.name} {c.isLeague && <span className="jud-chip chip-tint">תחרות ליגה</span>}</td>
                  <td><DateText date={c.date} end={c.endDate} /></td>
                  <td>{sessionsOf(c.sessions).length}</td>
                  <td className="small">{c.poolLayout?.name ?? 'ברירת מחדל'}</td>
                  <td className="small">
                    {sortByJudgeName(c.headJudges).map((h) => fullName(h.judge)).join(', ')}{' '}
                    <Link href={`/admin/competitions?edit=${c.id}#heads`} style={{ whiteSpace: 'nowrap' }}>{c.headJudges.length ? 'שינוי' : 'בחירת שופטים ראשיים'}</Link>
                  </td>
                  <td>
                    <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                      <Link href={`/admin/competitions?edit=${c.id}`} className="jud-btn-ghost sm" style={{ textDecoration: 'none' }} aria-label={`עריכת ${c.name}`}>עריכה</Link>
                      <Form
                        action={deleteCompetition}
                        submit="מחיקה"
                        submitClass="jud-btn-ghost sm danger"
                        confirm={
                          `למחוק את "${c.name}" יחד עם כל ההרשמות, השיבוצים וההערות שלה? הפעולה אינה הפיכה.` +
                          (c.isrCompId != null ? ' התחרות מגיעה מאתר האיגוד ולכן תוסתר מהסנכרון היומי ולא תיווצר מחדש.' : '')
                        }
                        inline
                      >
                        <input type="hidden" name="id" value={c.id} />
                      </Form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {archived.length > 0 && (
        <details className="card">
          <summary className="jud-heading h3" style={{ cursor: 'pointer' }}>תחרויות שהתקיימו ונוקו מהרשימות ({archived.length})</summary>
          <div className="row between" style={{ margin: '10px 0 12px' }}>
            <p className="small muted" style={{ flex: '1 1 300px' }}>
              התחרויות מוסתרות מלוח התחרויות, מעמוד השופט הראשי ומדוח הרישום. כל הנתונים שלהן נשמרו, והשיבוצים ממשיכים להיספר בדוח הכללי ובכרטיס השופט/ת.
            </p>
            <Form action={restoreArchivedCompetitions} submit="החזרת כולן" submitClass="jud-btn-ghost sm" confirm={`להחזיר ${archived.length} תחרויות לרשימות?`} inline />
          </div>
          <div className="tblwrap">
            <table className="jud-table cards">
              <thead><tr><th>שם</th><th>תאריך</th><th>מיקום</th><th></th></tr></thead>
              <tbody>
                {archived.map((c) => (
                  <tr key={c.id}>
                    <td style={{ fontWeight: 600 }}>{c.name}</td>
                    <td><DateText date={c.date} end={c.endDate} /></td>
                    <td>{c.location || '—'}</td>
                    <td>
                      <Form action={restoreArchivedCompetitions} submit="החזרה" submitClass="jud-btn-ghost sm" inline>
                        <input type="hidden" name="id" value={c.id} />
                      </Form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      {hidden.length > 0 && (
        <div className="card">
          <h3 className="jud-heading h3" style={{ marginBottom: 4 }}>תחרויות שהוסתרו מהסנכרון ({hidden.length})</h3>
          <p className="small muted" style={{ marginBottom: 12 }}>
            תחרויות מאתר האיגוד שנמחקו כאן. הסנכרון היומי מדלג עליהן. &quot;החזרה&quot; תיצור אותן מחדש בסנכרון הבא, בלי ההרשמות שנמחקו.
          </p>
          <div className="tblwrap">
            <table className="jud-table cards">
              <thead><tr><th>שם</th><th>תאריך</th><th>באתר האיגוד</th><th>הוסתרה</th><th></th></tr></thead>
              <tbody>
                {hidden.map((h) => (
                  <tr key={h.isrCompId}>
                    <td style={{ fontWeight: 600 }}>{h.name}</td>
                    <td><DateText date={h.date} /></td>
                    <td className="small"><a href={`https://isr.org.il/comp.asp?compID=${h.isrCompId}`} target="_blank" rel="noreferrer">{h.isrCompId}</a></td>
                    <td className="small jud-mono">{h.createdAt.toLocaleDateString('he-IL', { timeZone: 'Asia/Jerusalem' })}</td>
                    <td>
                      <Form action={unhideIsrCompetition} submit="החזרה" submitClass="jud-btn-ghost sm" inline>
                        <input type="hidden" name="isrCompId" value={h.isrCompId} />
                      </Form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
