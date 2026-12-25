import { requireUser } from '@/lib/authz';

type Doc = { title: string; about: string; file: string; size: string };

// הקבצים ב-public/files, ומוגנים בהתחברות דרך proxy.ts. קובץ חדש: מוסיפים לתיקייה ושורה ברשימה המתאימה
const RULES: Doc[] = [
  { title: 'תקנון התחרויות של World Aquatics', about: 'בתוקף מפברואר 2026. באנגלית, 558 עמודים.', file: 'world-aquatics-regulations-2026-02.pdf', size: '41MB' },
];
const HELP_PAGES: Doc[] = [];

export default async function RulesPage() {
  await requireUser();
  const section = (title: string, docs: Doc[], empty: string) => (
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
      </div>
    </div>
  );
  return (
    <div className="stack">
      {section('חוקת השחייה', RULES, 'עוד לא נוספו קבצים.')}
      {section('דפי עזר', HELP_PAGES, 'עוד לא נוספו דפי עזר.')}
    </div>
  );
}
