import type { Session } from '@/lib/utils';

// בחירת הצגות בטופס ההרשמה לתחרות (באתר ובקישור ההרשמה)
export default function SessionsField({ sessions, isChosen }: { sessions: Session[]; isChosen: (id: string) => boolean }) {
  if (!sessions.length)
    return <p className="small muted">התחרות עדיין לא חולקה להצגות, ולכן הרישום הוא לכל התחרות. כשיוגדרו הצגות, השופט/ת הראשי/ת יוכל/תוכל לשבץ אותך בכל אחת מהן.</p>;
  return (
    <div>
      <div className="lbl">הצגות בהן אוכל/ת לשפוט</div>
      <div className="row">
        {sessions.map((s) => (
          <label key={s.id} className="opt">
            <input type="checkbox" name="sessions" value={s.id} defaultChecked={isChosen(s.id)} /> {s.label}
          </label>
        ))}
      </div>
    </div>
  );
}
