import Form from './Form';
import CopyLink from './CopyLink';
import { setSignupOpen } from '@/actions/signup';

// ניהול קישור ההרשמה של תחרות. מוצג רק למי שמנהל/ת אותה (canManage)
export default function SignupLinkCard({ competitionId, token, active }: { competitionId: string; token: string | null; active: boolean }) {
  return (
    <div className="card">
      <h3 className="jud-heading h3" style={{ marginBottom: 4 }}>קישור הרשמה לשופטים</h3>
      <p className="small muted" style={{ marginBottom: 12 }}>
        שופטים נרשמים דרך הקישור בלי סיסמה, עם המייל והטלפון שלהם. מי שהפרטים שלו/ה לא מזוהים נכנס/ת לרשימת המתנה לאישור.
      </p>
      <div className="stack" style={{ gap: 10 }}>
        {active && token && <CopyLink path={`/join/${token}`} />}
        <Form
          action={setSignupOpen}
          submit={active ? 'סגירת הקישור' : token ? 'פתיחת הקישור מחדש' : 'יצירת קישור הרשמה'}
          submitClass={active ? 'jud-btn-ghost sm danger' : 'jud-btn-primary'}
          confirm={active ? 'לסגור את הקישור? לא יהיה אפשר להירשם דרכו עד שייפתח מחדש.' : undefined}
          inline
        >
          <input type="hidden" name="competitionId" value={competitionId} />
          <input type="hidden" name="open" value={active ? '0' : '1'} />
        </Form>
      </div>
    </div>
  );
}
