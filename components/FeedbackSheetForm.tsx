'use client';

import { useRef, useState } from 'react';
import Form from './Form';
import FeedbackSheet from './FeedbackSheet';
import SignatureCanvas from './SignatureCanvas';
import type { JudgeOption } from './JudgeSelect';
import type { FeedbackComp } from './FeedbackForm';
import { saveFeedback } from '@/actions/feedback';
import { FEEDBACK_ROLES, SCALE, sectionsFor } from '@/lib/feedbackForm';
import { at, CHECKS, LINES, lineSize, markAt, MARK_ROWS, NOTE_MAX, NOTES, noteSize, pt } from '@/lib/feedbackSheet';

const NOTE_LABELS = { strengths: 'נקודות חוזקה בולטות', improve: 'נקודות הדורשות תרגול נוסף', notes: 'הערות כלליות ואירועים מיוחדים' };
type Who = 'mentor' | 'trainee';
const SIGN_LABELS: Record<Who, string> = { mentor: 'חתימת החונך/ת', trainee: 'חתימת החניך/ה' };

// מילוי ישירות על הטופס המקורי
export default function FeedbackSheetForm({ judges, comps, mentor, today }: { judges: JudgeOption[]; comps: FeedbackComp[]; mentor: string; today: string }) {
  const [v, setV] = useState({ trainee: '', mentor, competition: '', location: '', date: today, moreAt: '' });
  const [role, setRole] = useState('');
  const [next, setNext] = useState('');
  const [notes, setNotes] = useState({ strengths: '', improve: '', notes: '' });
  const [signs, setSigns] = useState<Record<Who, string>>({ mentor: '', trainee: '' });
  const dialogs = { mentor: useRef<HTMLDialogElement>(null), trainee: useRef<HTMLDialogElement>(null) };

  // שם שמתאים לכרטיס אחד בדיוק מקושר אליו; אחרת נשמר השם כפי שהוקלד
  const matches = judges.filter((j) => j.name === v.trainee.trim());
  const items = sectionsFor(role).flatMap((s) => s.items);

  const line = (k: keyof typeof v, label: string, extra?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <input
      className="fbo-in"
      style={{ ...at(LINES[k]), fontSize: pt(lineSize(v[k], LINES[k])) }}
      value={v[k]}
      onChange={(e) => setV({ ...v, [k]: e.target.value })}
      maxLength={150}
      autoComplete="off"
      aria-label={label}
      {...extra}
    />
  );
  const marks = (page: 1 | 2) =>
    items.filter((i) => MARK_ROWS[i.key].page === page).map((i) => (
      <div key={i.key} role="radiogroup" aria-label={`${i.title}: ${i.text}`}>
        {SCALE.map((m, col) => (
          <label key={m.value} className="fbo-mark" style={markAt(i.key, col, 11.5)} title={m.label}>
            <input type="radio" name={`r-${i.key}`} value={m.value} aria-label={`${m.short}, ${m.label}`} required />
            <span aria-hidden="true">{m.short}</span>
          </label>
        ))}
      </div>
    ));

  return (
    <Form action={saveFeedback} submit="שמירת המשוב" className="stack">
      <FeedbackSheet page={1}>
        {line('trainee', 'שם החניך/ה', { name: 'traineeName', list: 'fbo-judges', required: true, placeholder: 'בחירה או הקלדה' })}
        <datalist id="fbo-judges">{judges.map((j) => (<option key={j.id} value={j.name}>{j.note?.trim()}</option>))}</datalist>
        <input type="hidden" name="traineeId" value={matches.length === 1 ? matches[0].id : ''} />
        {line('mentor', 'שם החונך/ת', { name: 'mentorName', required: true })}
        {line('competition', 'שם התחרות', {
          name: 'competition',
          list: 'fbo-comps',
          required: true,
          placeholder: 'בחירה או הקלדה',
          onChange: (e) => {
            const name = e.target.value;
            const c = comps.find((x) => x.name === name);
            setV({ ...v, competition: name, ...(c && { location: c.location, date: today >= c.first && today <= c.last ? today : c.first }) });
          },
        })}
        <datalist id="fbo-comps">{[...new Set(comps.map((c) => c.name))].map((n) => (<option key={n} value={n} />))}</datalist>
        {line('location', 'מיקום', { name: 'location' })}
        {line('date', 'תאריך', { name: 'date', type: 'date', required: true })}
        <select className="fbo-in" style={{ ...at(LINES.role), fontSize: pt(10) }} name="role" value={role} onChange={(e) => setRole(e.target.value)} aria-label="תפקיד בהצגה" required>
          <option value="">בחירת תפקיד</option>
          {FEEDBACK_ROLES.map((r) => (<option key={r} value={r}>{r}</option>))}
        </select>
        <input className="fbo-in" style={{ ...at(LINES.sessionNo), fontSize: pt(10) }} type="number" name="sessionNo" min={1} max={50} inputMode="numeric" aria-label="הצגת חניכה מס'" required />
        {marks(1)}
        {(['strengths', 'improve', 'notes'] as const).map((k) => (
          <textarea
            key={k}
            className="fbo-in"
            style={{ ...at(NOTES[k]), fontSize: pt(noteSize(notes[k]) ?? 6) }}
            name={k}
            value={notes[k]}
            onChange={(e) => setNotes({ ...notes, [k]: e.target.value })}
            maxLength={NOTE_MAX}
            aria-label={NOTE_LABELS[k]}
          />
        ))}
        {(['ready', 'more'] as const).map((k) => (
          <label key={k} className="fbo-check" style={at(CHECKS[k])}>
            <input type="radio" name="next" value={k} checked={next === k} onChange={() => setNext(k)} aria-label={k === 'ready' ? 'החניך/ה מוכן/ה לשיפוט עצמאי בתפקיד זה' : 'החניך/ה זקוק/ה להצגת חניכה נוספת'} required />
            <span aria-hidden="true">✓</span>
          </label>
        ))}
        {line('moreAt', 'הצגת חניכה נוספת ב', { name: 'moreAt', disabled: next === 'ready' })}
        {(['mentor', 'trainee'] as const).map((w) => (
          <button key={w} type="button" className="fbo-in fbo-sign" style={{ ...at(LINES[`${w}Sign`]), fontSize: pt(9) }} aria-label={`${SIGN_LABELS[w]}${signs[w] ? ', נחתם' : ''}`} onClick={() => dialogs[w].current!.showModal()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {signs[w] ? <img src={signs[w]} alt="" /> : 'לחיצה לחתימה'}
          </button>
        ))}
      </FeedbackSheet>

      <FeedbackSheet page={2}>
        <div className="fbo-in" style={{ ...at(LINES.trainee2), fontSize: pt(lineSize(v.trainee, LINES.trainee2)) }}>{v.trainee}</div>
        <div className="fbo-in" style={{ ...at(LINES.date2), fontSize: pt(10) }}>{v.date.split('-').reverse().join('/')}</div>
        {marks(2)}
      </FeedbackSheet>

      {(['mentor', 'trainee'] as const).map((w) => (
        <dialog key={w} ref={dialogs[w]} className="card fbo-dialog" aria-label={SIGN_LABELS[w]}>
          <SignatureCanvas label={SIGN_LABELS[w]} onChange={(i) => setSigns((s) => ({ ...s, [w]: i }))} />
          <button type="button" className="jud-btn-primary" style={{ marginTop: 12 }} onClick={() => dialogs[w].current!.close()}>סיום</button>
          <input type="hidden" name={`${w}Sign`} value={signs[w]} />
        </dialog>
      ))}
      <p className="small muted">בעמוד השני אפשר לסמן רק את החלק של התפקיד שנבחר. חתימת החניך/ה אינה חובה. אחרי השמירה אי אפשר לשנות את המשוב, רק למחוק ולמלא מחדש.</p>
    </Form>
  );
}
