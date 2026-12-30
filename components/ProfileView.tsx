import Link from 'next/link';
import FilterForm from 'next/form';
import { prisma } from '@/lib/prisma';
import Form from './Form';
import { updateProfile, changePassword } from '@/actions/profile';
import { fullName, seasonOf, sessionsOf } from '@/lib/utils';
import DateText from './DateText';
import RowCount from './RowCount';
import InternationalCompsField from './InternationalCompsField';
import { parseInternationalComps } from '@/lib/internationalComps';
import PhotoField from './PhotoField';
import { photoSrc } from '@/lib/photo';
import { EXPERIENCE_ROLES, TRAINING_ROLES, isCardRole, parseExperienceRoles } from '@/lib/constants';
import { showMail } from '@/lib/email';
import type { User } from '@prisma/client';

type SP = { season?: string; name?: string; loc?: string; role?: string };

export default async function ProfileView({ target, viewer, basePath, sp }: { target: User; viewer: User; basePath: string; sp: SP }) {
  const own = target.id === viewer.id;
  const admin = viewer.isAdmin;
  const targetRoles = parseExperienceRoles(target.roleExperience);
  const legacyRoles = targetRoles.filter((r) => !isCardRole(r));

  // שיבוצים באתר + היסטוריית שיפוט מיובאת (מלפני האתר)
  const [assigns, history, photo, taught] = await Promise.all([
    prisma.assignment.findMany({ where: { judgeId: target.id }, include: { competition: true } }),
    prisma.judgingHistory.findMany({ where: { judgeId: target.id } }),
    prisma.userPhoto.findUnique({ where: { userId: target.id }, select: { userId: true, updatedAt: true } }),
    prisma.courseMeeting.findMany({ where: { judgeId: target.id }, include: { course: true }, orderBy: { date: 'desc' } }),
  ]);
  const rows = [
    ...assigns.map((a) => ({
      key: a.id,
      sessionKey: `${a.competitionId}|${a.sessionId}`,
      compName: a.competition.name,
      date: a.competition.date as Date | null,
      location: a.competition.location,
      session: sessionsOf(a.competition.sessions).find((x) => x.id === a.sessionId)?.label ?? '',
      role: a.role,
      label: a.positionLabel || a.role,
      season: seasonOf(a.competition.date),
      imported: false,
      count: 1,
    })),
    ...history.map((h) => ({
      key: h.id,
      sessionKey: h.id,
      compName: h.competition,
      date: h.date,
      location: h.location,
      session: h.fedCompId ? [h.sessions === 1 ? 'הצגה אחת' : `${h.sessions} הצגות`, h.lodging && 'לינה'].filter(Boolean).join(' · ') : '',
      role: h.role,
      label: h.role,
      season: h.date ? seasonOf(h.date) : h.season ? `${h.season - 1}/${h.season}` : '',
      imported: true,
      count: h.sessions,
    })),
  ].sort((x, y) => (y.date?.getTime() ?? 0) - (x.date?.getTime() ?? 0));

  const seasons = Array.from(new Set(rows.map((r) => r.season).filter(Boolean))).sort().reverse();
  const roles = Array.from(new Set(rows.map((r) => r.role)));
  const q = (sp.name ?? '').toLowerCase();
  const l = (sp.loc ?? '').toLowerCase();
  const shown = rows.filter(
    (r) => (!sp.season || r.season === sp.season) && (!q || r.compName.toLowerCase().includes(q)) && (!l || r.location.toLowerCase().includes(l)) && (!sp.role || r.role === sp.role),
  );

  // כמה הצגות: שני תפקידים באותה הצגה נספרים פעם אחת. בהיסטוריה המיובאת נספר מספר ההצגות שנרשם (בגיליון הישן כל רישום הוא הצגה)
  const countSessions = (list: typeof rows) => [...new Map(list.map((r) => [r.sessionKey, r.count])).values()].reduce((a, b) => a + b, 0);

  return (
    <div className="stack">
      <div className="card">
        <h2 className="jud-heading h2" style={{ marginBottom: 16 }}>
          כרטיס פרטים אישיים{!own && ` — ${fullName(target)}`}
        </h2>
        <PhotoField userId={target.id} name={fullName(target)} src={photo && photoSrc(photo)} />
        <Form action={updateProfile} submit="שמירה" className="stack">
          <input type="hidden" name="userId" value={target.id} />
          <div className="grid2">
            <div><label className="lbl">שם פרטי</label><input className="jud-input" name="firstName" defaultValue={target.firstName} disabled={!admin} /></div>
            <div><label className="lbl">שם משפחה</label><input className="jud-input" name="lastName" defaultValue={target.lastName} disabled={!admin} /></div>
            <div><label className="lbl">אגודה</label><input className="jud-input" name="club" defaultValue={target.club} /></div>
            <div><label className="lbl">מספר טלפון</label><input className="jud-input jud-mono" name="phone" defaultValue={target.phone} /></div>
            <div><label className="lbl">כתובת מייל</label><input className="jud-input" dir="ltr" name="email" defaultValue={showMail(target.email)} /></div>
            <div><label className="lbl">כתובת מגורים</label><input className="jud-input" name="address" defaultValue={target.address} maxLength={200} placeholder="רחוב ומספר, עיר" /></div>
            <div>
              <label className="lbl">ותק (שנה, חודש)</label>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input className="jud-input jud-mono" type="number" name="seniorityYear" defaultValue={target.seniorityYear ?? ''} placeholder="שנה" />
                <input className="jud-input jud-mono" type="number" name="seniorityMonth" defaultValue={target.seniorityMonth ?? ''} placeholder="חודש" />
              </div>
            </div>
          </div>
          <div>
            <div className="row between" style={{ marginBottom: 4 }}>
              <h3 className="jud-heading h3">ניסיון ותפקידים</h3>
              <span className={`jud-chip ${admin ? 'chip-ok' : 'chip-lock'}`}>{admin ? 'ניתן לעריכה (מנהל/ת)' : 'לעריכת מנהל/ת בלבד'}</span>
            </div>
            <p className="small muted" style={{ marginBottom: 12 }}>שדות אלה מתעדכנים רק ע״י מנהל/ת המערכת.</p>
            <div style={{ marginBottom: 14 }}>
              <label className="lbl">ניסיון בתפקידים</label>
              <div className="row">
                {EXPERIENCE_ROLES.map((r) => (
                  <label key={r} className="opt">
                    <input type="checkbox" name="roleExperience" value={r} defaultChecked={targetRoles.includes(r)} disabled={!admin} /> {r}
                  </label>
                ))}
              </div>
              {admin && (
                <p className="small muted" style={{ marginTop: 6 }}>
                  סימון &quot;שופט ראשי&quot; בדרג כלשהו נותן הרשאה לעמוד השופט הראשי ולדוח הרישום: שיבוץ במפה, נוכחות, מחיקת הרשמות וצפייה בטלפונים. בתחרות ששובצו לה שופטים ראשיים רק הם יכולים לשנות, והשאר בצפייה בלבד.
                </p>
              )}
              {legacyRoles.length > 0 && (
                <p className="small muted" style={{ marginTop: 6 }}>ערך קודם שאינו ברשימה: {legacyRoles.join(', ')}</p>
              )}
            </div>
            <div style={{ marginBottom: 14 }} role="group" aria-label="שופט/ת בהכשרה לתפקיד">
              <div className="lbl">שופט/ת בהכשרה לתפקיד</div>
              <div className="row">
                {TRAINING_ROLES.map((t) => (
                  <label key={t.id} className="opt">
                    <input type="checkbox" name="roleExperience" value={t.id} defaultChecked={targetRoles.includes(t.id)} disabled={!admin} /> {t.label}
                  </label>
                ))}
              </div>
              {admin && <p className="small muted" style={{ marginTop: 6 }}>מוצג לשופט/ת הראשי/ת ליד השם, וממליץ על עמדת החניכה המתאימה במפה. לא נותן הסמכה לתפקיד ולא הרשאות.</p>}
            </div>
            <div style={{ marginBottom: 14 }}>
              <label className="opt" style={{ width: 'fit-content' }}>
                <input type="checkbox" name="isInstructor" defaultChecked={target.isInstructor} disabled={!admin} /> מעביר/ה קורסי שופטים
              </label>
              {admin && <p className="small muted" style={{ marginTop: 6 }}>פותח את הלשונית &quot;קורסי שופטים&quot;, לרישום המפגשים לצורך החזר נסיעות.</p>}
            </div>
            <div style={{ marginBottom: 14 }}><label className="lbl">השתתפות בקורסים וסמינרים</label><textarea className="jud-input" rows={2} name="courses" defaultValue={target.courses} disabled={!admin} /></div>
            <InternationalCompsField initial={parseInternationalComps(target.internationalComps)} disabled={!admin} />
          </div>
        </Form>
      </div>

      <div className="card">
        <h3 className="jud-heading h3" style={{ marginBottom: 12 }}>התחרויות שבהן {own ? 'השתתפתי' : 'השתתפ/ה'}</h3>
        {/* סינון בלי טעינת העמוד מחדש ובלי קפיצה למעלה; ה-key מעדכן את השדות גם אחרי "ניקוי" */}
        <FilterForm key={JSON.stringify([sp.season, sp.name, sp.loc, sp.role])} action={basePath} scroll={false} className="grid2" style={{ marginBottom: 16 }}>
          <div>
            <label className="lbl">עונה</label>
            <select className="jud-input" name="season" defaultValue={sp.season ?? ''}>
              <option value="">כל העונות</option>
              {seasons.map((s) => (<option key={s} value={s}>{s}</option>))}
            </select>
          </div>
          <div><label className="lbl">שם התחרות</label><input className="jud-input" name="name" defaultValue={sp.name ?? ''} placeholder="חיפוש לפי שם" /></div>
          <div><label className="lbl">מיקום</label><input className="jud-input" name="loc" defaultValue={sp.loc ?? ''} placeholder="חיפוש לפי מיקום" /></div>
          <div>
            <label className="lbl">תפקיד שבוצע</label>
            <select className="jud-input" name="role" defaultValue={sp.role ?? ''}>
              <option value="">כל התפקידים</option>
              {roles.map((r) => (<option key={r} value={r}>{r}</option>))}
            </select>
          </div>
          <div className="row"><button className="jud-btn-ghost" type="submit">סינון</button><Link href={basePath} scroll={false} className="small">ניקוי</Link><RowCount shown={countSessions(shown)} total={countSessions(rows)} one="הצגה אחת" many="הצגות" /></div>
        </FilterForm>
        {rows.length === 0 ? (
          <div className="muted">טרם שובצ/ה לתפקיד באף תחרות.</div>
        ) : shown.length === 0 ? (
          <div className="muted">אין תוצאות התואמות את הסינון שנבחר.</div>
        ) : (
          <div className="tblwrap">
            <table className="jud-table cards">
              <thead><tr><th>עונה</th><th>תחרות</th><th>תאריך</th><th>מיקום</th><th>הצגה</th><th>תפקיד</th></tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.key}>
                    <td className="jud-mono muted">{r.season}</td>
                    <td>{r.compName}</td>
                    <td>{r.date ? <DateText date={r.date} /> : '—'}</td>
                    <td>{r.location || '—'}</td>
                    <td className="small">{r.session || (r.imported ? 'היסטוריה' : '—')}</td>
                    <td><span className="jud-chip chip-accent">{r.label}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {taught.length > 0 && (
        <div className="card">
          <h3 className="jud-heading h3" style={{ marginBottom: 12 }}>קורסים {own ? 'שהעברתי' : 'שהעביר/ה'}</h3>
          <div className="tblwrap">
            <table className="jud-table cards">
              <thead><tr><th>קורס</th><th>תאריך</th><th>מיקום</th><th>סטטוס</th></tr></thead>
              <tbody>
                {taught.map((m) => (
                  <tr key={m.id}>
                    <td>{m.course.name}</td>
                    <td><DateText date={m.date} /></td>
                    <td>{m.online ? 'בזום' : m.course.location}</td>
                    <td><span className={`jud-chip ${m.approvedAt ? 'chip-ok' : 'chip-accent'}`}>{m.approvedAt ? 'מאושר' : 'ממתין לאישור'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {own && (
        <div className="card">
          <h3 className="jud-heading h3" style={{ marginBottom: 12 }}>שינוי סיסמה</h3>
          <Form action={changePassword} submit="עדכון סיסמה" className="stack" resetOnOk>
            <div className="grid3">
              <div><label className="lbl">סיסמה נוכחית</label><input className="jud-input" type="password" dir="ltr" name="current" autoComplete="current-password" required /></div>
              <div><label className="lbl">סיסמה חדשה</label><input className="jud-input" type="password" dir="ltr" name="next" autoComplete="new-password" minLength={8} required /></div>
              <div><label className="lbl">אימות סיסמה</label><input className="jud-input" type="password" dir="ltr" name="confirm" autoComplete="new-password" minLength={8} required /></div>
            </div>
          </Form>
        </div>
      )}
    </div>
  );
}
