'use client';

import { useState } from 'react';

type Comp = { id: string; name: string; location: string; days: string[] };

const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const WEEK = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const pad = (n: number) => String(n).padStart(2, '0');
const show = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const lastOf = (ym: string) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
const addMonth = (ym: string, n: number) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);

// דוח החזרי נסיעה: בחירת טווח בלוח שנה, התחרויות שבטווח, וכתובת לכל בריכה
export default function TravelReport({ comps, today, focus }: { comps: Comp[]; today: string; focus?: string }) {
  const f = comps.find((c) => c.id === focus);
  const [month, setMonth] = useState((f?.days[0] ?? today).slice(0, 7));
  const [from, setFrom] = useState(f?.days[0] ?? '');
  const [to, setTo] = useState(f?.days[f.days.length - 1] ?? '');
  const [off, setOff] = useState(() => new Set(f ? comps.filter((c) => c.id !== f.id).map((c) => c.id) : []));
  const [venues, setVenues] = useState<Record<string, string>>({});

  const range = (a: string, b: string) => {
    setFrom(a);
    setTo(b);
    setOff(new Set());
  };
  // לחיצה ראשונה = התחלה, שנייה = סיום (בכל סדר). לחיצה נוספת מתחילה טווח חדש
  const pick = (d: string) => (!from || to ? range(d, '') : d < from ? range(d, from) : range(from, d));

  const end = to || from;
  const inRange = from ? comps.filter((c) => c.days.some((d) => d >= from && d <= end)) : [];
  const chosen = inRange.filter((c) => !off.has(c.id));
  const byDay = new Map<string, string[]>();
  for (const c of comps) for (const d of c.days) if (d.startsWith(month)) byDay.set(d, [...(byDay.get(d) ?? []), c.name]);
  const lead = new Date(month + '-01T12:00:00Z').getUTCDay();

  return (
    <form method="get" action="/api/export/travel">
      <input type="hidden" name="from" value={from} />
      <input type="hidden" name="to" value={end} />
      <div className="travel-grid">
        <div>
          <div className="row between" style={{ marginBottom: 8, flexWrap: 'nowrap' }}>
            <button type="button" className="jud-btn-ghost sm" aria-label="החודש הקודם" onClick={() => setMonth(addMonth(month, -1))}>›</button>
            <strong aria-live="polite">{MONTHS[+month.slice(5, 7) - 1]} {month.slice(0, 4)}</strong>
            <button type="button" className="jud-btn-ghost sm" aria-label="החודש הבא" onClick={() => setMonth(addMonth(month, 1))}>‹</button>
          </div>
          <div className="cal">
            {WEEK.map((w) => (<div key={w} className="cal-w">{w}</div>))}
            {Array.from({ length: lastOf(month) }, (_, i) => {
              const d = `${month}-${pad(i + 1)}`;
              const names = byDay.get(d);
              const edge = d === from || d === to;
              const on = !!from && d >= from && d <= end;
              return (
                <button
                  key={d}
                  type="button"
                  className={`cal-d ${on ? 'on' : ''} ${edge ? 'edge' : ''} ${d === today ? 'today' : ''}`}
                  style={i === 0 ? { gridColumnStart: lead + 1 } : undefined}
                  aria-pressed={on}
                  aria-label={show(d) + (names ? `, ${names.length === 1 ? 'תחרות אחת' : `${names.length} תחרויות`}` : '')}
                  title={names?.join('\n')}
                  onClick={() => pick(d)}
                >
                  {i + 1}
                  {names && <span className="cal-dot" />}
                </button>
              );
            })}
          </div>
          <div className="row" style={{ marginTop: 8, gap: 8 }}>
            <button type="button" className="jud-btn-ghost sm" onClick={() => range(`${month}-01`, `${month}-${lastOf(month)}`)}>כל החודש</button>
            {from && <button type="button" className="jud-btn-ghost sm" onClick={() => range('', '')}>ניקוי</button>}
          </div>
          <p className="small muted" style={{ marginTop: 8 }}>לחצו על יום ההתחלה ואז על יום הסיום. נקודה = יש תחרות באותו יום.</p>
        </div>

        <div>
          <div className="lbl" role="status">
            {!from ? 'עוד לא נבחרו תאריכים' : from === end ? `התאריך שנבחר: ${show(from)}` : `הטווח שנבחר: ${show(from)} עד ${show(end)}`}
          </div>
          {from && inRange.length === 0 && <div className="small muted">אין תחרויות בתאריכים האלה.</div>}
          {inRange.length > 0 && (
            <>
              <p className="small muted" style={{ marginBottom: 8 }}>המרחק מחושב עד הכתובת שכתובה כאן. כדאי להשלים רחוב ועיר, במיוחד כשיש רק שם בריכה.</p>
              <div className="stack" style={{ gap: 10, maxHeight: 420, overflowY: 'auto' }}>
                {inRange.map((c) => (
                  <div key={c.id} className="note-item">
                    <label className="check" style={{ fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        name="c"
                        value={c.id}
                        checked={!off.has(c.id)}
                        onChange={(e) => {
                          const n = new Set(off);
                          if (e.target.checked) n.delete(c.id);
                          else n.add(c.id);
                          setOff(n);
                        }}
                      />
                      <span>{c.name} <span className="small muted jud-mono" style={{ fontWeight: 400 }}>{show(c.days[0])}{c.days.length > 1 ? ` עד ${show(c.days[c.days.length - 1])}` : ''}</span></span>
                    </label>
                    {!off.has(c.id) && (
                      <input
                        className="jud-input"
                        style={{ marginTop: 6 }}
                        name={`venue_${c.id}`}
                        value={venues[c.id] ?? c.location}
                        onChange={(e) => setVenues({ ...venues, [c.id]: e.target.value })}
                        placeholder="כתובת הבריכה: שם, רחוב ומספר, עיר"
                        aria-label={`כתובת הבריכה של ${c.name}`}
                      />
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
          <button className="jud-btn-primary" type="submit" style={{ marginTop: 14 }} disabled={!chosen.length}>יצירת דוח החזרי נסיעה (Excel)</button>
        </div>
      </div>
    </form>
  );
}
