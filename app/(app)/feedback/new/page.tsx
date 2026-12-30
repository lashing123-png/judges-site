import Link from 'next/link';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/authz';
import { canGiveFeedback } from '@/lib/feedback';
import { parseExperienceRoles, trainingLabel } from '@/lib/constants';
import { fullName, iso, sortByName } from '@/lib/utils';
import FeedbackForm from '@/components/FeedbackForm';
import FeedbackSheetForm from '@/components/FeedbackSheetForm';

export default async function NewFeedback(props: { searchParams: Promise<{ view?: string }> }) {
  const [{ view }, me] = await Promise.all([props.searchParams, requireUser()]);
  const large = view === 'large';
  const FormView = large ? FeedbackForm : FeedbackSheetForm;
  if (!(await canGiveFeedback(me))) redirect('/profile');
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  const [users, comps] = await Promise.all([
    prisma.user.findMany({ where: { status: 'ACTIVE', id: { not: me.id } }, select: { id: true, firstName: true, lastName: true, club: true, roleExperience: true } }).then(sortByName),
    // תחרויות שכבר התחילו, מהאחרונה אחורה
    prisma.competition.findMany({ where: { date: { lte: new Date(today + 'T23:59:59Z') } }, orderBy: { date: 'desc' }, take: 100, select: { id: true, name: true, location: true, date: true, endDate: true } }),
  ]);
  return (
    <div className="stack">
      <p className="phone-only small">
        {large ? <Link href="/feedback/new">למילוי על הטופס המקורי</Link> : <>בטלפון אפשר לגלול הצידה, או <Link href="/feedback/new?view=large">למלא בתצוגה מוגדלת</Link>. המשוב יישמר על אותו טופס.</>}
      </p>
      <FormView
        today={today}
        mentor={fullName(me)}
        judges={users.map((u) => {
          const training = trainingLabel(parseExperienceRoles(u.roleExperience));
          return { id: u.id, name: fullName(u), extra: u.club, note: training && ` (${training})` };
        })}
        comps={comps.map((c) => ({ id: c.id, name: c.name, location: c.location, first: iso(c.date), last: iso(c.endDate ?? c.date) }))}
      />
    </div>
  );
}
