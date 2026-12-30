'use client';

import { useState } from 'react';
import Form from './Form';
import { addMeetings } from '@/actions/courses';
import type { ActionResult } from '@/lib/action';

type Row = { date: string; online: boolean; lodging: boolean };
const blank: Row = { date: '', online: false, lodging: false };

// רישום קורס: קורס חדש או קיים, ושורה לכל מפגש. instructors נשלח רק לאדמין
export default function CourseForm({ courses, instructors }: { courses: { id: string; name: string; location: string }[]; instructors?: { id: string; name: string }[] }) {
  const [courseId, setCourseId] = useState('');
  const [rows, setRows] = useState<Row[]>([blank]);
  const set = (i: number, r: Partial<Row>) => setRows(rows.map((x, k) => (k === i ? { ...x, ...r } : x)));
  const course = courses.find((c) => c.id === courseId);

  async function submit(prev: ActionResult, fd: FormData) {
    const r = await addMeetings(prev, fd);
    if (r.ok) {
      setRows([blank]);
      setCourseId('');
    }
    return r;
  }

  return (
    <Form action={submit} submit="שמירת המפגשים" className="stack" resetOnOk>
      <input type="hidden" name="meetings" value={JSON.stringify(rows)} />
      <div className="grid2">
        {instructors && (
          <div>
            <label className="lbl" htmlFor="cr-judge">מי העביר/ה</label>
            <select id="cr-judge" className="jud-input" name="judgeId" defaultValue="" required>
              <option value="" disabled>בחירה</option>
              {instructors.map((j) => (<option key={j.id} value={j.id}>{j.name}</option>))}
            </select>
          </div>
        )}
        <div>
          <label className="lbl" htmlFor="cr-course">קורס</label>
          <select id="cr-course" className="jud-input" name="courseId" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            <option value="">קורס חדש</option>
            {courses.map((c) => (<option key={c.id} value={c.id}>{c.name}{c.location && `, ${c.location}`}</option>))}
          </select>
        </div>
        {!course && (
          <>
            <div><label className="lbl" htmlFor="cr-name">שם הקורס</label><input id="cr-name" className="jud-input" name="name" maxLength={200} required placeholder="למשל: קורס מודדי זמן, חיפה" /></div>
            <div><label className="lbl" htmlFor="cr-loc">כתובת הקורס</label><input id="cr-loc" className="jud-input" name="location" maxLength={200} placeholder="מקום, רחוב ומספר, עיר" /></div>
          </>
        )}
      </div>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="lbl">מפגשים</legend>
        <div className="stack" style={{ gap: 8 }}>
          {rows.map((r, i) => (
            <div key={i} className="row">
              <input className="jud-input" type="date" style={{ width: 170 }} value={r.date} onChange={(e) => set(i, { date: e.target.value })} aria-label={`תאריך מפגש ${i + 1}`} required />
              <label className="opt"><input type="checkbox" checked={r.online} onChange={(e) => set(i, { online: e.target.checked, lodging: false })} /> בזום</label>
              {!r.online && <label className="opt"><input type="checkbox" checked={r.lodging} onChange={(e) => set(i, { lodging: e.target.checked })} /> קיבלתי לינה באותו לילה</label>}
              {rows.length > 1 && <button type="button" className="jud-btn-ghost sm" onClick={() => setRows(rows.filter((_, k) => k !== i))}>הסרה</button>}
            </div>
          ))}
          <button type="button" className="jud-btn-ghost sm" style={{ width: 'fit-content' }} onClick={() => setRows([...rows, blank])}>+ מפגש נוסף</button>
        </div>
      </fieldset>
    </Form>
  );
}
