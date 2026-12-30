import type { ReactNode } from 'react';
import Link from 'next/link';
import { requireUser } from '@/lib/authz';
import { canGiveFeedback } from '@/lib/feedback';

type Doc = { title: string; about: string; file: string; size: string };

// הקבצים ב-public/files, ומוגנים בהתחברות דרך proxy.ts. קובץ חדש: מוסיפים לתיקייה ושורה ברשימה המתאימה
const RULES: Doc[] = [
  { title: 'תקנון התחרויות של World Aquatics', about: 'בתוקף מנובמבר 2026. באנגלית, 602 עמודים. פרק השחייה מתחיל בעמוד 52.', file: 'world-aquatics-regulations-2026-11.pdf', size: '38MB' },
];
const HELP_PAGES: Doc[] = [
  { title: 'כרטיס עזר: עבירות בשחייה ומספרי הסעיפים בחוקה', about: 'כרטיס רשמי של World Aquatics מיוני 2026. באנגלית, עמוד אחד.', file: 'swimming-rule-reference-card-2026-06.pdf', size: '129KB' },
];
const LAP_SHEETS: Doc[] = [
  { title: 'דף ספירה 400 מ׳ חופשי, בריכה ארוכה (50 מ׳)', about: 'טופס רשמי של World Aquatics. באנגלית, עמוד אחד עם 4 טבלאות ספירה.', file: 'lap-count-400-50m.pdf', size: '41KB' },
  { title: 'דף ספירה 400 מ׳ חופשי, בריכה קצרה (25 מ׳)', about: 'טופס רשמי של World Aquatics. באנגלית, עמוד אחד עם 4 טבלאות ספירה.', file: 'lap-count-400-25m.pdf', size: '42KB' },
  { title: 'דף ספירה 800 מ׳ חופשי, בריכה ארוכה (50 מ׳)', about: 'טופס רשמי של World Aquatics. באנגלית, עמוד אחד עם 4 טבלאות ספירה.', file: 'lap-count-800-50m.pdf', size: '47KB' },
  { title: 'דף ספירה 800 מ׳ חופשי, בריכה קצרה (25 מ׳)', about: 'טופס רשמי של World Aquatics. באנגלית, עמוד אחד עם 4 טבלאות ספירה.', file: 'lap-count-800-25m.pdf', size: '48KB' },
  { title: 'דף ספירה 1500 מ׳ חופשי, בריכה ארוכה (50 מ׳)', about: 'טופס רשמי של World Aquatics. באנגלית, עמוד אחד עם 3 טבלאות ספירה.', file: 'lap-count-1500-50m.pdf', size: '49KB' },
  { title: 'דף ספירה 1500 מ׳ חופשי, בריכה קצרה (25 מ׳)', about: 'טופס רשמי של World Aquatics. באנגלית, עמוד אחד עם 3 טבלאות ספירה.', file: 'lap-count-1500-25m.pdf', size: '49KB' },
];
const FORMS: Doc[] = [
  { title: 'כרטיס חניך, קורס שופטים (5 הצגות)', about: 'להדפסה ולמילוי במהלך החניכה, עם קוד QR להרשמה לאתר. עמוד אחד.', file: 'trainee-card-5-sessions.pdf', size: '185KB' },
];

export default async function RulesPage() {
  const feedback = await canGiveFeedback(await requireUser());
  const section = (title: string, docs: Doc[], empty: string, extra?: ReactNode) => (
    <div className="card">
      <h2 className="jud-heading h2" style={{ marginBottom: 12 }}>{title}</h2>
      {docs.length === 0 && <div className="muted">{empty}</div>}
      <div className="stack" style={{ gap: 8 }}>
        {docs.map((d) => (
          <div key={d.file} className="note-item row between" style={{ gap: 10 }}>
            <div>
              <div style={{ fontWeight: 600 }}>{d.title}</div>
              <div className="small muted">{d.about}</div>
            </div>
            <a className="jud-btn-primary" style={{ textDecoration: 'none' }} href={`/files/${d.file}`} target="_blank" rel="noreferrer" aria-label={`פתיחת ${d.title}`}>פתיחה (PDF, ‏{d.size})</a>
          </div>
        ))}
        {extra}
      </div>
    </div>
  );
  return (
    <div className="stack">
      {section('חוקת השחייה', RULES, 'עוד לא נוספו קבצים.')}
      {section('טפסים', FORMS, 'עוד לא נוספו טפסים.', feedback && (
        <div className="note-item row between" style={{ gap: 10 }}>
          <div>
            <div style={{ fontWeight: 600 }}>טופס משוב לחניכה בשיפוט</div>
            <div className="small muted">למילוי באתר, לשופטים ראשיים בלבד. אחרי השמירה אפשר להדפיס או לשמור כ-PDF.</div>
          </div>
          <Link className="jud-btn-primary" style={{ textDecoration: 'none' }} href="/feedback/new">מילוי באתר</Link>
        </div>
      ))}
      {section('דפי עזר', HELP_PAGES, 'עוד לא נוספו דפי עזר.')}
      {section('דפי ספירה', LAP_SHEETS, 'עוד לא נוספו דפי ספירה.')}
    </div>
  );
}
