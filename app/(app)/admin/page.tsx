import { prisma } from '@/lib/prisma';
import { requireAdminPage } from '@/lib/authz';
import Form from '@/components/Form';
import ImportJudgesForm from '@/components/ImportJudgesForm';
import ImportHistoryForm from '@/components/ImportHistoryForm';
import JudgesTable from '@/components/JudgesTable';
import Phone from '@/components/Phone';
import { approveUser, createUser, rejectUser, setSignupAlerts } from '@/actions/admin';
import { hasHeadProfile } from '@/lib/constants';
import { fullName, sortByName } from '@/lib/utils';
import { showMail } from '@/lib/email';
import { mailReady } from '@/lib/mail';
import Link from 'next/link';

export default async function AdminUsers() {
  const me = await requireAdminPage();
  const [users, historyRows, historyLinked, meetings] = await Promise.all([
    prisma.user.findMany().then(sortByName),
    prisma.judgingHistory.count(),
    prisma.judgingHistory.count({ where: { judgeId: { not: null } } }),
    prisma.courseMeeting.count({ where: { approvedAt: null } }),
  ]);
  const historyCounts = { rows: historyRows, linked: historyLinked };
  const pending = users.filter((u) => u.status === 'PENDING');
  const others = users.filter((u) => u.status !== 'PENDING');

  return (
    <div className="stack">
      {meetings > 0 && <div className="notice info"><span>{meetings === 1 ? 'מפגש קורס אחד ממתין' : `${meetings} מפגשי קורסים ממתינים`} לאישור. <Link href="/courses">לאישור ›</Link></span></div>}
      <div className="card">
        <h3 className="jud-heading h3" style={{ marginBottom: 10 }}>יצירת חשבון ע״י מנהל/ת</h3>
        <p className="small muted" style={{ marginBottom: 12 }}>נוצר חשבון פעיל עם סיסמה זמנית שמוצגת פעם אחת. יש להעביר אותה לשופט/ת, והוא/היא יכול/ה להחליף אותה בעמוד הכרטיס. בלי מייל נוצר כרטיס לשיבוץ ולהיסטוריה בלבד, בלי אפשרות להתחבר.</p>
        <Form action={createUser} submit="יצירת חשבון" className="stack" resetOnOk>
          <div className="grid3">
            <div><label className="lbl">שם פרטי</label><input className="jud-input" name="firstName" required /></div>
            <div><label className="lbl">שם משפחה</label><input className="jud-input" name="lastName" required /></div>
            <div><label className="lbl">מייל (לא חובה)</label><input className="jud-input" type="email" dir="ltr" name="email" /></div>
            <div><label className="lbl">אגודה</label><input className="jud-input" name="club" /></div>
            <div><label className="lbl">טלפון</label><input className="jud-input jud-mono" name="phone" /></div>
          </div>
        </Form>
      </div>

      <div className="card" id="pending">
        <h2 className="jud-heading h2" style={{ marginBottom: 10 }}>בקשות הרשמה ממתינות ({pending.length})</h2>
        {pending.length === 0 ? (
          <div className="muted small">אין בקשות ממתינות.</div>
        ) : (
          <div className="tblwrap">
            <table className="jud-table cards">
              <thead><tr><th>שם</th><th>מייל</th><th>אגודה</th><th>טלפון</th><th>נרשם/ה</th><th></th></tr></thead>
              <tbody>
                {pending.map((u) => (
                  <tr key={u.id}>
                    <td style={{ fontWeight: 600 }}>{fullName(u)}</td>
                    <td dir="ltr" style={{ textAlign: 'right' }}>{u.email}</td>
                    <td>{u.club}</td>
                    <td><Phone value={u.phone} /></td>
                    <td className="jud-mono small">{u.createdAt.toLocaleDateString('he-IL')}</td>
                    <td>
                      <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                        <Form action={approveUser} submit="אישור" submitClass="jud-btn-primary" inline><input type="hidden" name="userId" value={u.id} /></Form>
                        <Form action={rejectUser} submit="דחייה" submitClass="jud-btn-ghost sm danger" confirm={`לדחות ולמחוק את הבקשה של ${fullName(u)}?`} inline><input type="hidden" name="userId" value={u.id} /></Form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {mailReady() && (
          <div className="row small" style={{ marginTop: 14 }}>
            <span>{me.signupAlerts ? `על כל הרשמה חדשה נשלח מייל אל ${showMail(me.email)}.` : 'לא נשלח אליך מייל על הרשמות חדשות.'}</span>
            <Form action={setSignupAlerts} submit={me.signupAlerts ? 'כיבוי התראות במייל' : 'הפעלת התראות במייל'} submitClass="jud-btn-ghost sm" inline><input type="hidden" name="on" value={me.signupAlerts ? '0' : '1'} /></Form>
          </div>
        )}
      </div>

      <div className="card">
        <h2 className="jud-heading h2" style={{ marginBottom: 10 }}>שופטים וחשבונות</h2>
        <JudgesTable
          meId={me.id}
          users={others.map((u) => ({ id: u.id, firstName: u.firstName, lastName: u.lastName, email: showMail(u.email), club: u.club, phone: u.phone, status: u.status, isAdmin: u.isAdmin, isHead: hasHeadProfile(u.roleExperience) }))}
        />
      </div>

      <div className="card">
        <h3 className="jud-heading h3" style={{ marginBottom: 10 }}>ייבוא שופטים מקובץ</h3>
        <p className="small muted" style={{ marginBottom: 12 }}>
          ייבוא מקובץ Excel או CSV, למשל ייצוא בעלי התפקידים של איגוד השחייה. העמודות מזוהות לפי הכותרת (שם פרטי, שם משפחה, מייל, טלפון, אגודה, ותק), והמייל משמש לזיהוי.
          שופטים חדשים נוצרים כחשבונות פעילים ללא סיסמה ידועה: כדי לתת גישה, יש ללחוץ &quot;איפוס סיסמה&quot; ולהעביר את הסיסמה הזמנית. אצל שופטים קיימים מתמלאים רק שדות ריקים.
          תעודת זהות, תאריך לידה וכתובת אינם מיובאים.
        </p>
        <ImportJudgesForm />
      </div>

      <div className="card">
        <h3 className="jud-heading h3" style={{ marginBottom: 10 }}>ייבוא היסטוריית שיפוט</h3>
        <p className="small muted" style={{ marginBottom: 12 }}>
          היסטוריית השיבוצים מלפני האתר (מגיליון &quot;שופטי שחייה - תחרויות&quot;). מוצגת בכרטיס כל שופט/ת, נספרת בדוח הכללי, ומשמשת להמלצות בשיבוץ.
        </p>
        <ImportHistoryForm current={historyCounts} />
      </div>
    </div>
  );
}
