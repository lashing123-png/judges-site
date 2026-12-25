'use client';

import Link from 'next/link';
import { useRef, useState, useTransition } from 'react';
import { addActivity, removeFromActivity } from '@/actions/activities';
import type { ActionResult } from '@/lib/action';
import type { Activity, ActivityKind } from '@/lib/activities';
import { matchesSearch } from './tableSort';

type Row = Activity & { key: string; judges: { id: string; name: string }[] };
const KINDS: { id: ActivityKind; label: string }[] = [
  { id: 'course', label: 'קורס / סמינר' },
  { id: 'intl', label: 'תחרות בינ״ל' },
];
const EMPTY: Activity = { kind: 'course', name: '', year: '', location: '' };

export default function ActivityManager({ activities, judges }: { activities: Row[]; judges: { id: string; name: string; club: string }[] }) {
  const [form, setForm] = useState<Activity>(EMPTY);
  const [picked, setPicked] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const top = useRef<HTMLDivElement>(null);
  const drop = useRef<HTMLDetailsElement>(null);
  const upd = (patch: Partial<Activity>) => setForm((f) => ({ ...f, ...patch }));
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const shown = judges.filter((j) => matchesSearch(q, [j.name, j.club]));
  const chosen = judges.filter((j) => picked.includes(j.id));

  function save() {
    start(async () => {
      const r = await addActivity({ ...form, judgeIds: picked });
      setMsg(r);
      if (r.ok) {
        setForm({ ...EMPTY, kind: form.kind });
        setPicked([]);
        setQ('');
        if (drop.current) drop.current.open = false;
      }
    });
  }

  function remove(a: Row, j: { id: string; name: string }) {
    if (!window.confirm(`להסיר את "${a.name}" מהכרטיס של ${j.name}?`)) return;
    start(async () => setMsg(await removeFromActivity({ kind: a.kind, name: a.name, year: a.year, location: a.location, judgeId: j.id })));
  }

  // הוספת שופטים לפעילות קיימת: אותם פרטים בדיוק, ונשאר רק לבחור שופטים
  function more(a: Row) {
    setForm({ kind: a.kind, name: a.name, year: a.year, location: a.location });
    setPicked([]);
    setMsg(null);
    if (drop.current) drop.current.open = true;
    top.current?.scrollIntoView({ behavior: 'smooth' });
  }

  return (
    <div className="stack">
      <div className="card" ref={top}>
        <h2 className="jud-heading h2" style={{ marginBottom: 6 }}>הוספת קורס או תחרות בינ״ל</h2>
        <p className="small muted" style={{ marginBottom: 14 }}>מזינים פעם אחת ובוחרים מי השתתפ/ה. הפעילות נוספת לכרטיס של כל מי שנבחרו.</p>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (!pending) save();
          }}
        >
          <div className="row" role="group" aria-label="סוג הפעילות">
            {KINDS.map((k) => (
              <label key={k.id} className={`opt ${form.kind === k.id ? 'on' : ''}`}>
                <input type="radio" name="kind" checked={form.kind === k.id} onChange={() => upd({ kind: k.id })} /> {k.label}
              </label>
            ))}
          </div>
          <div className="grid3">
            <div><label className="lbl" htmlFor="act-name">{form.kind === 'intl' ? 'שם התחרות' : 'שם הקורס / הסמינר'}</label><input id="act-name" className="jud-input" value={form.name} onChange={(e) => upd({ name: e.target.value })} maxLength={200} required /></div>
            <div><label className="lbl" htmlFor="act-year">שנה</label><input id="act-year" className="jud-input jud-mono" inputMode="numeric" maxLength={4} value={form.year} onChange={(e) => upd({ year: e.target.value })} /></div>
            <div><label className="lbl" htmlFor="act-loc">מיקום</label><input id="act-loc" className="jud-input" value={form.location} onChange={(e) => upd({ location: e.target.value })} maxLength={120} /></div>
          </div>
          <div>
            <div className="lbl">שופטים שהשתתפו</div>
            <details ref={drop} className="pick-drop">
              <summary className="jud-input">{picked.length ? `נבחרו ${picked.length}` : '— בחירת שופטים —'}</summary>
              <div className="pick-body">
                <input
                  className="jud-input"
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                  placeholder="חיפוש לפי שם או אגודה"
                  aria-label="חיפוש שופט/ת"
                />
                <div className="stack extra-spots" style={{ marginTop: 8 }}>
                  {shown.map((j) => (
                    <label key={j.id} className={`opt ${picked.includes(j.id) ? 'on' : ''}`}>
                      <input type="checkbox" checked={picked.includes(j.id)} onChange={() => toggle(j.id)} />
                      <span>{j.name}{j.club && <span className="small muted"> · {j.club}</span>}</span>
                    </label>
                  ))}
                  {shown.length === 0 && <div className="small muted">לא נמצאו שופטים</div>}
                </div>
              </div>
            </details>
            {chosen.length > 0 && (
              <div className="row" style={{ gap: 6, marginTop: 8 }}>
                {chosen.map((j) => (
                  <button key={j.id} type="button" className="jud-btn-ghost sm" aria-label={`ביטול הבחירה של ${j.name}`} onClick={() => toggle(j.id)}>{j.name} ✕</button>
                ))}
              </div>
            )}
          </div>
          <div><button type="submit" className="jud-btn-primary" disabled={pending}>{pending ? '...' : 'הוספה לכרטיסים'}</button></div>
          {msg && <div className={`msg ${msg.ok ? 'ok' : 'err'}`} role="status">{msg.message}</div>}
        </form>
      </div>

      {KINDS.map((k) => {
        const list = activities.filter((a) => a.kind === k.id);
        return (
          <div key={k.id} className="card">
            <h3 className="jud-heading h3" style={{ marginBottom: 10 }}>{k.id === 'intl' ? 'תחרויות בינ״ל' : 'קורסים וסמינרים'} ({list.length})</h3>
            {list.length === 0 ? (
              <div className="muted small">עדיין לא הוזנו.</div>
            ) : (
              <div className="stack">
                {list.map((a) => (
                  <div key={a.key} className="note-item">
                    <div className="row between" style={{ gap: 8 }}>
                      <span><b>{a.name}</b>{[a.location, a.year].filter(Boolean).map((x) => ` · ${x}`)} <span className="small muted">({a.judges.length})</span></span>
                      <button type="button" className="jud-btn-ghost sm" onClick={() => more(a)}>+ הוספת שופטים</button>
                    </div>
                    <div className="row" style={{ gap: 10, marginTop: 6 }}>
                      {a.judges.map((j) => (
                        <span key={j.id}>
                          <Link href={`/profile/${j.id}`}>{j.name}</Link>{' '}
                          <button type="button" className="rec-pick" style={{ color: 'var(--lock)' }} disabled={pending} aria-label={`הסרת ${j.name}`} title="הסרה" onClick={() => remove(a, j)}>✕</button>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
