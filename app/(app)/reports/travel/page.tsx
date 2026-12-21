import { prisma } from '@/lib/prisma';
import { requireAdminPage } from '@/lib/authz';
import { distanceReady } from '@/lib/googleDistance';
import { competitionDayList } from '@/lib/travel';
import TravelReport from '@/components/TravelReport';

export default async function TravelReportPage(props: { searchParams: Promise<{ c?: string }> }) {
  const { c } = await props.searchParams;
  await requireAdminPage();
  // גם תחרויות שנוקו מהרשימות: החזרי נסיעה מוגשים אחרי שהתחרות הסתיימה
  const comps = (await prisma.competition.findMany({ orderBy: { date: 'asc' } })).map((x) => ({ id: x.id, name: x.isLeague ? `${x.name} (ליגה)` : x.name, location: x.location, days: competitionDayList(x) }));

  return (
    <div className="card">
      <h2 className="jud-heading h2">יצירת דוח החזר נסיעות</h2>
      <p className="small muted" style={{ marginBottom: 12 }}>
        ההחזר הוא 1 ₪ לכל ק&quot;מ (התעריף בתא אחד בגיליון הסיכום, ואפשר לשנות אותו שם), הלוך וחזור לכל יום השתתפות, בלי קשר למספר ההצגות. מי שלן/ה בין הימים מקבל/ת הלוך ביום הראשון וחזור ביום האחרון. מי שסומן/ה &quot;לא הגיע/ה&quot; לא נכלל/ת. בתחרות שסומנה &quot;ליגה&quot; מקבל/ת החזר רק מי שהוגדר/ה בה שופט/ת ראשי/ת (בשיבוץ שופטים ראשיים או בתפקיד שופט/ת ראשי/ת במפת הבריכה); השאר מופיעים בגיליון נפרד.
      </p>
      {!distanceReady() && (
        <div className="notice info" style={{ marginBottom: 12 }}>
          האתר עוד לא מחובר ל-Google Maps, ולכן המרחקים משוערים: ממרכז היישוב של השופט/ת אל הבריכה, בקו אווירי עם תוספת לכבישים (בדרך כלל עד כ-13% מהמרחק האמיתי). אפשר לתקן ק&quot;מ בגיליון &quot;מרחקים&quot; שבקובץ, והסכומים יתעדכנו.
        </div>
      )}
      <TravelReport key={c ?? ''} comps={comps} today={new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' })} focus={c} />
    </div>
  );
}
