'use client';

import { useState } from 'react';
import Form from './Form';
import JudgeSelect, { type JudgeOption } from './JudgeSelect';
import SignatureCanvas from './SignatureCanvas';
import { saveFeedback } from '@/actions/feedback';
import { FEEDBACK_ROLES, SCALE, sectionsFor } from '@/lib/feedbackForm';
import { NOTE_MAX } from '@/lib/feedbackSheet';

export type FeedbackComp = { id: string; name: string; location: string; first: string; last: string };

// תצוגה מוגדלת לטלפון, עם אותם שדות. המשוב השמור מוצג על הטופס המקורי
export default function FeedbackForm({ judges, comps, mentor, today }: { judges: JudgeOption[]; comps: FeedbackComp[]; mentor: string; today: string }) {
  const [trainee, setTrainee] = useState('');
  const [comp, setComp] = useState({ name: '', location: '', date: today });
  const [role, setRole] = useState('');
  const [next, setNext] = useState('');
  const [signs, setSigns] = useState({ mentor: '', trainee: '' });

  return (
    <Form action={saveFeedback} submit="שמירת המשוב" className="stack">
      <div className="card">
        <h2 className="jud-heading h2" style={{ marginBottom: 12 }}>טופס משוב לחניכה בשיפוט</h2>
        <div className="grid2">
          <div>
            <div className="lbl">שם החניך/ה</div>
            <JudgeSelect name="traineeId" judges={judges} value={trainee} onChange={setTrainee} emptyLabel="— בחירה, או הקלדת שם למטה —" />
            {!trainee && <input className="jud-input" style={{ marginTop: 6 }} name="traineeName" maxLength={150} placeholder="אין כרטיס באתר? להקליד שם מלא" aria-label="שם החניך/ה, אם אין כרטיס באתר" />}
          </div>
          <div><label className="lbl" htmlFor="fb-mentor">שם החונך/ת</label><input id="fb-mentor" className="jud-input" name="mentorName" defaultValue={mentor} maxLength={150} required /></div>
          <div>
            <label className="lbl" htmlFor="fb-pick">בחירת תחרות מהאתר</label>
            <select
              id="fb-pick"
              className="jud-input"
              defaultValue=""
              onChange={(e) => {
                const c = comps.find((x) => x.id === e.target.value);
                if (c) setComp({ name: c.name, location: c.location, date: today >= c.first && today <= c.last ? today : c.first });
              }}
            >
              <option value="">— תחרות אחרת: להקליד למטה —</option>
              {comps.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
            </select>
          </div>
          <div><label className="lbl" htmlFor="fb-comp">שם התחרות</label><input id="fb-comp" className="jud-input" name="competition" value={comp.name} onChange={(e) => setComp({ ...comp, name: e.target.value })} maxLength={150} required /></div>
          <div><label className="lbl" htmlFor="fb-loc">מיקום</label><input id="fb-loc" className="jud-input" name="location" value={comp.location} onChange={(e) => setComp({ ...comp, location: e.target.value })} maxLength={150} /></div>
          <div><label className="lbl" htmlFor="fb-date">תאריך</label><input id="fb-date" className="jud-input" type="date" name="date" value={comp.date} onChange={(e) => setComp({ ...comp, date: e.target.value })} required /></div>
          <div>
            <label className="lbl" htmlFor="fb-role">תפקיד בהצגה</label>
            <select id="fb-role" className="jud-input" name="role" value={role} onChange={(e) => setRole(e.target.value)} required>
              <option value="">— בחירה —</option>
              {FEEDBACK_ROLES.map((r) => (<option key={r} value={r}>{r}</option>))}
            </select>
          </div>
          <div><label className="lbl" htmlFor="fb-no">הצגת חניכה מס&apos;</label><input id="fb-no" className="jud-input" type="number" name="sessionNo" min={1} max={50} inputMode="numeric" required /></div>
        </div>
      </div>

      <div className="card">
        <h3 className="jud-heading h3" style={{ marginBottom: 6 }}>הערכה</h3>
        <p className="small muted" style={{ marginBottom: 12 }}>{SCALE.map((s) => `${s.short} ${s.label}`).join(' · ')}. לתפקיד מציב, שופט ראשי או מזניק נפתח חלק נוסף לפי התפקיד שנבחר.</p>
        <div className="stack">
          {sectionsFor(role).map((s) => (
            <section key={s.title}>
              <h4 className="fb-head">{s.title}</h4>
              {s.items.map((i) => (
                <fieldset key={i.key} className="fb-row">
                  <legend className="fb-text"><b>{i.title}:</b> {i.text}</legend>
                  <div className="fb-marks">
                    {SCALE.map((m) => (
                      <label key={m.value} className="fb-mark" title={m.label}>
                        <input type="radio" name={`r-${i.key}`} value={m.value} aria-label={`${m.short}, ${m.label}`} required />
                        <span aria-hidden="true">{m.short}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            </section>
          ))}
        </div>
      </div>

      <div className="card stack">
        <h3 className="jud-heading h3">סיכום</h3>
        <div><label className="lbl" htmlFor="fb-s">נקודות חוזקה בולטות (לשימור)</label><textarea id="fb-s" className="jud-input" name="strengths" rows={3} maxLength={NOTE_MAX} /></div>
        <div><label className="lbl" htmlFor="fb-i">נקודות הדורשות תרגול נוסף (לשיפור)</label><textarea id="fb-i" className="jud-input" name="improve" rows={3} maxLength={NOTE_MAX} /></div>
        <div><label className="lbl" htmlFor="fb-n">הערות כלליות ואירועים מיוחדים</label><textarea id="fb-n" className="jud-input" name="notes" rows={3} maxLength={NOTE_MAX} /></div>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="lbl">המלצה להמשך</legend>
          <label className="check"><input type="radio" name="next" value="ready" checked={next === 'ready'} onChange={() => setNext('ready')} required /> החניך/ה מוכן/ה לשיפוט עצמאי בתפקיד זה</label>
          <label className="check"><input type="radio" name="next" value="more" checked={next === 'more'} onChange={() => setNext('more')} /> החניך/ה זקוק/ה להצגת חניכה נוספת</label>
          {next === 'more' && <input className="jud-input" style={{ marginTop: 6 }} name="moreAt" maxLength={150} placeholder="הצגת חניכה נוספת ב: (תפקיד, תחרות או נושא)" aria-label="הצגת חניכה נוספת ב" />}
        </fieldset>
      </div>

      <div className="card stack">
        <h3 className="jud-heading h3">חתימות</h3>
        <SignatureCanvas label="חתימת החונך/ת" onChange={(i) => setSigns((s) => ({ ...s, mentor: i }))} />
        <SignatureCanvas label="חתימת החניך/ה (אפשר להשאיר ריק אם לא נמצא/ת לידך)" onChange={(i) => setSigns((s) => ({ ...s, trainee: i }))} />
        <input type="hidden" name="mentorSign" value={signs.mentor} />
        <input type="hidden" name="traineeSign" value={signs.trainee} />
        <p className="small muted">אחרי השמירה אי אפשר לשנות את המשוב, רק למחוק ולמלא מחדש.</p>
      </div>
    </Form>
  );
}
