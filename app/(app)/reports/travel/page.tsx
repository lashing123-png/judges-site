import { showMail } from '@/lib/email';
import { prisma } from '@/lib/prisma';
import { requireAdminPage } from '@/lib/authz';
import { distanceReady } from '@/lib/googleDistance';
import { mailReady } from '@/lib/mail';
import { waNumber } from '@/lib/signup';
import { competitionDayList } from '@/lib/travel';
import { fullName, sortByName } from '@/lib/utils';
import TravelReport from '@/components/TravelReport';

export default async function TravelReportPage(props: { searchParams: Promise<{ c?: string }> }) {
  const { c } = await props.searchParams;
  await requireAdminPage();
  // גם תחרויות שנוקו מהרשימות: החזרי נסיעה מוגשים אחרי שהתחרות הסתיימה
  const [list, judges] = await Promise.all([
    prisma.competition.findMany({ orderBy: { date: 'asc' }, include: { registrations: { where: { noShow: false }, select: { judgeId: true, lodging: true } } } }),
    prisma.user.findMany({ where: { registrations: { some: { noShow: false } } }, select: { id: true, firstName: true, lastName: true, email: true, phone: true, club: true } }),
  ]);
  const comps = list.map((x) => ({ id: x.id, name: x.isLeague ? `${x.name} (ליגה)` : x.name, location: x.location, days: competitionDayList(x), judgeIds: x.registrations.map((r) => r.judgeId), lodged: x.registrations.filter((r) => r.lodging).length }));

  return (
    <div className="card">
      <h2 className="jud-heading h2">יצירת דוח החזר נסיעות</h2>
      <p className="small muted" style={{ marginBottom: 12 }}>
        ההחזר הוא 1 ₪ לכל ק&quot;מ (התעריף בתא אחד בגיליון הסיכום, ואפשר לשנות אותו שם), הלוך וחזור לכל יום השתתפות, בלי קשר למספר ההצגות. מי שקיבל/ה לינה בתחרות מקבל/ת רק הלוך ביום הראשון וחזור ביום האחרון, ולכן כדאי לסמן את הלינות לפני הפקת הדוח. מי שסומן/ה &quot;לא הגיע/ה&quot; לא נכלל/ת. בתחרות שסומנה &quot;ליגה&quot; מקבל/ת החזר רק מי שהוגדר/ה בה שופט/ת ראשי/ת (בשיבוץ שופטים ראשיים או בתפקיד שופט/ת ראשי/ת במפת הבריכה); השאר מופיעים בגיליון נפרד.
      </p>
      {!distanceReady() && (
        <div className="notice info" style={{ marginBottom: 12 }}>
          האתר עוד לא מחובר ל-Google Maps, ולכן המרחקים משוערים: ממרכז היישוב של השופט/ת אל הבריכה, בקו אווירי עם תוספת לכבישים (בדרך כלל עד כ-13% מהמרחק האמיתי). אפשר לתקן ק&quot;מ בגיליון &quot;מרחקים&quot; שבקובץ, והסכומים יתעדכנו.
        </div>
      )}
      <TravelReport key={c ?? ''} canMail={mailReady()} comps={comps} judges={sortByName(judges).map((j) => ({ id: j.id, name: fullName(j), email: showMail(j.email), wa: waNumber(j.phone), extra: j.club }))} today={new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' })} focus={c} />
    </div>
  );
}
