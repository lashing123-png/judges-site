import Link from 'next/link';
import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { joinByLink } from '@/actions/signup';
import { signupLinkActive } from '@/lib/signup';
import { lodgingNights, lodgingOffered, sessionsOf } from '@/lib/utils';
import DateText from '@/components/DateText';
import Form from '@/components/Form';
import LodgingField from '@/components/LodgingField';
import SessionsField from '@/components/SessionsField';

export const metadata: Metadata = { title: 'הרשמה לשיפוט בתחרות', robots: { index: false, follow: false } };

// עמוד ציבורי (בלי התחברות): רק פרטי התחרות והטופס. לא מציגים כאן שופטים, נרשמים או טלפונים.
export default async function JoinPage(props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  const comp = await prisma.competition.findUnique({ where: { signupToken: token } });

  if (!comp || !signupLinkActive(comp))
    return (
      <div className="authbox">
        <div className="card stack">
          <h1 className="jud-heading" style={{ fontSize: 24 }}>ההרשמה סגורה</h1>
          <p className="muted">הקישור אינו פעיל. יש לפנות למארגני התחרות, או להירשם דרך <Link href="/login">האזור האישי</Link>.</p>
        </div>
      </div>
    );

  return (
    <div className="authbox" style={{ maxWidth: 620 }}>
      <div className="card stack">
        <div>
          <p className="muted small">שופטי השחייה בישראל · הרשמה לשיפוט</p>
          <h1 className="jud-heading" style={{ fontSize: 22, margin: '4px 0 8px' }}>{comp.name}</h1>
          <div className="row muted" style={{ gap: 14 }}>
            <DateText date={comp.date} end={comp.endDate} />
            {comp.location && <span>{comp.location}</span>}
            {comp.statuteUrl && <a href={comp.statuteUrl} target="_blank" rel="noreferrer">לתקנון ↗</a>}
          </div>
        </div>
        <Form action={joinByLink} submit="הרשמה לתחרות" className="stack">
          <input type="hidden" name="token" value={token} />
          <div className="grid2">
            <div><label className="lbl" htmlFor="j-first">שם פרטי</label><input id="j-first" className="jud-input" name="firstName" autoComplete="given-name" maxLength={60} required /></div>
            <div><label className="lbl" htmlFor="j-last">שם משפחה</label><input id="j-last" className="jud-input" name="lastName" autoComplete="family-name" maxLength={60} required /></div>
            <div><label className="lbl" htmlFor="j-mail">מייל</label><input id="j-mail" className="jud-input" type="email" dir="ltr" name="email" autoComplete="email" required /></div>
            <div><label className="lbl" htmlFor="j-phone">טלפון</label><input id="j-phone" className="jud-input jud-mono" type="tel" dir="ltr" name="phone" autoComplete="tel" maxLength={40} required /></div>
          </div>
          <p className="small muted">יש להזין את המייל והטלפון שרשומים אצלנו בכרטיס השופט/ת, כדי שההרשמה תיקלט מיד.</p>
          <SessionsField sessions={sessionsOf(comp.sessions)} isChosen={() => false} />
          {lodgingOffered(comp) && <LodgingField nights={lodgingNights(comp)} needed={false} chosen={[]} />}
          {/* שדה מלכודת לבוטים: מוסתר ממשתמשים */}
          <input name="website" tabIndex={-1} autoComplete="off" className="hp" aria-hidden="true" />
        </Form>
      </div>
    </div>
  );
}
