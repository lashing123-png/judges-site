'use client';

import { useState, type FormEvent } from 'react';
import { sendTravelReport } from '@/actions/travel';
import JudgeSelect from './JudgeSelect';

type Comp = { id: string; name: string; location: string; days: string[]; judgeIds: string[]; lodged: number; course?: boolean };
type Judge = { id: string; name: string; email: string; wa: string; extra?: string };

const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const WEEK = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const pad = (n: number) => String(n).padStart(2, '0');
const show = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const lastOf = (ym: string) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
const addMonth = (ym: string, n: number) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7);

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const countLabel = (list: Comp[]) => {
  const k = list.filter((c) => c.course).length;
  const n = list.length - k;
  return [n && (n === 1 ? 'תחרות אחת' : `${n} תחרויות`), k && (k === 1 ? 'קורס אחד' : `${k} קורסים`)].filter(Boolean).join(', ');
};

// דוח החזרי נסיעה: בחירת טווח בלוח שנה, התחרויות שבטווח, וכתובת לכל בריכה
export default function TravelReport({ comps, judges, today, focus, canMail }: { comps: Comp[]; judges: Judge[]; today: string; focus?: string; canMail: boolean }) {
  const f = comps.find((c) => c.id === focus);
  const [month, setMonth] = useState((f?.days[0] ?? today).slice(0, 7));
  const [from, setFrom] = useState(f?.days[0] ?? '');
  const [to, setTo] = useState(f?.days[f.days.length - 1] ?? '');
  const [off, setOff] = useState(() => new Set(f ? comps.filter((c) => c.id !== f.id).map((c) => c.id) : []));
  const [venues, setVenues] = useState<Record<string, string>>({});
  const [judgeId, setJudgeId] = useState('');
  const [busy, setBusy] = useState(false);
  // key: הבחירה שעבורה הוכן הקובץ. כל שינוי בבחירה מסתיר אותו, כדי שלא יישלח קובץ ישן
  const [result, setResult] = useState<{ key: string; file?: File; error?: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [mail, setMail] = useState<{ file: File; ok: boolean; message: string } | null>(null); // תוצאת השליחה של הקובץ הזה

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
  const inChosen = new Set(chosen.flatMap((c) => c.judgeIds));
  const options = judges.filter((j) => inChosen.has(j.id));
  const judge = options.find((j) => j.id === judgeId);
  const key = JSON.stringify([from, end, judge?.id, chosen.map((c) => [c.id, venues[c.id] ?? c.location])]);
  const ready = result?.key === key ? result : null;

  // דוח כללי יורד ישירות. דוח לשופט/ת אחד/ת מוכן קודם בעמוד, כי הדפדפן מאפשר שיתוף רק מיד אחרי לחיצה
  async function prepare(e: FormEvent<HTMLFormElement>) {
    if (!judge) return;
    e.preventDefault();
    const qs = new URLSearchParams(new FormData(e.currentTarget) as unknown as Record<string, string>);
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch(`/api/export/travel?${qs}`);
      if (!res.ok) {
        const error = res.status === 404 || res.status === 400 ? await res.text() : 'לא הצלחנו להכין את הקובץ. כדאי לרענן את העמוד ולנסות שוב.';
        setResult({ key, error });
        return;
      }
      const name = decodeURIComponent(res.headers.get('Content-Disposition')?.split("''")[1] ?? 'travel.xlsx');
      setResult({ key, file: new File([await res.blob()], name, { type: XLSX_TYPE }) });
    } catch {
      setResult({ key, error: 'לא הצלחנו להכין את הקובץ. כדאי לבדוק את החיבור ולנסות שוב.' });
    } finally {
      setBusy(false);
    }
  }
  async function send(file: File) {
    if (!judge || !window.confirm(`לשלוח את הדוח במייל אל ${judge.name} (${judge.email})?`)) return;
    const fd = new FormData();
    for (const [k, v] of Object.entries({ judgeId: judge.id, from, to: end })) fd.set(k, v);
    fd.set('file', file);
    setSending(true);
    try {
      setMail({ file, ...(await sendTravelReport(fd)) });
    } catch {
      setMail({ file, ok: false, message: 'השליחה נכשלה. כדאי לבדוק את החיבור ולנסות שוב.' });
    } finally {
      setSending(false);
    }
  }
  const period = from === end ? show(from) : `${show(from)} עד ${show(end)}`;
  const subject = `דוח החזר נסיעות ${from ? period : ''}`;
  const sent = mail && mail.file === ready?.file ? mail : null;
  const text = `שלום ${judge?.name ?? ''},\nמצורף דוח החזר הנסיעות שלך: ${from ? period : ''}.`;
  const canShare = (file: File) => typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

  const byDay = new Map<string, string[]>();
  for (const c of comps) for (const d of c.days) if (d.startsWith(month)) byDay.set(d, [...(byDay.get(d) ?? []), c.name]);
  const lead = new Date(month + '-01T12:00:00Z').getUTCDay();

  return (
    <form method="get" action="/api/export/travel" onSubmit={prepare}>
      <input type="hidden" name="from" value={from} />
      <input type="hidden" name="to" value={end} />
      <div style={{ marginBottom: 18 }}>
        <div className="row">
          <button className="jud-btn-primary" type="submit" disabled={!chosen.length || busy}>
            {busy ? 'מכין את הקובץ...' : judge ? `הכנת הדוח של ${judge.name}` : 'יצירת דוח החזרי נסיעה (Excel)'}
          </button>
          <span className="small muted" role="status">
            {!from ? 'קודם בוחרים תאריכים בלוח השנה' : !chosen.length ? 'לא נבחרו תחרות או קורס בתאריכים האלה' : `${from === end ? show(from) : `${show(from)} עד ${show(end)}`} · ${countLabel(chosen)} · ${judge ? judge.name : 'כל השופטים'}`}
          </span>
        </div>
        <div role="status">
          {ready?.error && <div className="notice info" style={{ marginTop: 12 }}>{ready.error}</div>}
          {ready?.file && judge && (
            <div className="notice info" id="send" style={{ marginTop: 12, display: 'block' }}>
              <strong>הדוח של {judge.name} מוכן</strong>
              <div className="row" style={{ gap: 8, marginTop: 8 }}>
                {canShare(ready.file) && (
                  <button type="button" className="jud-btn-primary" onClick={() => navigator.share({ files: [ready.file!], title: subject, text }).catch(() => {})}>שליחת הקובץ (וואטסאפ, מייל ועוד)</button>
                )}
                {canMail && judge.email && (
                  <button type="button" className="jud-btn-primary" disabled={sending || !!sent?.ok} onClick={() => send(ready.file!)}>{sending ? 'שולח...' : sent?.ok ? 'נשלח ✓' : 'שליחה במייל לשופט/ת'}</button>
                )}
                {judge.wa && (
                  <button
                    type="button"
                    className="jud-btn-ghost"
                    onClick={() => {
                      download(ready.file!);
                      window.open(`https://wa.me/${judge.wa}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
                    }}
                  >
                    הורדה ופתיחת וואטסאפ
                  </button>
                )}
                <button type="button" className="jud-btn-ghost" onClick={() => download(ready.file!)}>הורדה בלבד</button>
              </div>
              {sent && <div className={`msg ${sent.ok ? 'ok' : 'err'}`} role="status">{sent.message}</div>}
              {judge.wa && <p className="small muted" style={{ marginTop: 8 }}>וואטסאפ: השיחה עם {judge.name} נפתחת עם הודעה מוכנה. את הקובץ שירד צריך לצרף לשיחה, כי וואטסאפ לא מאפשר לאתר לצרף אותו.</p>}
              {canMail && !judge.email && <p className="small muted" style={{ marginTop: 8 }}>אין מייל בכרטיס של {judge.name}, ולכן אי אפשר לשלוח מכאן במייל.</p>}
              {canMail && judge.email && <p className="small muted" style={{ marginTop: 8 }}>המייל נשלח מחשבון המייל של האתר אל {judge.email}, עם הדוח מצורף.</p>}
            </div>
          )}
        </div>
      </div>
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
                  aria-label={show(d) + (names ? `, ${names.join(', ')}` : '')}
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
          <p className="small muted" style={{ marginTop: 8 }}>לחצו על יום ההתחלה ואז על יום הסיום. נקודה = יש תחרות או קורס באותו יום.</p>
        </div>

        <div>
          <div className="lbl" role="status">
            {!from ? 'עוד לא נבחרו תאריכים' : from === end ? `התאריך שנבחר: ${show(from)}` : `הטווח שנבחר: ${show(from)} עד ${show(end)}`}
          </div>
          {from && inRange.length === 0 && <div className="small muted">אין תחרויות או קורסים בתאריכים האלה.</div>}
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
                    {!c.course && c.days.length > 1 && c.judgeIds.length > 0 && (
                      <div className="small">
                        {c.lodged ? `סומנה לינה: ${c.lodged} מתוך ${c.judgeIds.length}` : <strong>לא סומנה לינה לאף שופט/ת</strong>} · <a href={`/head/${c.id}?lodging=1#lodging`} target="_blank" rel="noopener">סימון לינות</a>
                      </div>
                    )}
                    {!off.has(c.id) && (
                      <input
                        className="jud-input"
                        style={{ marginTop: 6 }}
                        name={`venue_${c.id}`}
                        value={venues[c.id] ?? c.location}
                        onChange={(e) => setVenues({ ...venues, [c.id]: e.target.value })}
                        placeholder="כתובת: שם המקום, רחוב ומספר, עיר"
                        aria-label={`הכתובת של ${c.name}`}
                      />
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
          {options.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <div className="lbl">דוח לשופט/ת אחד/ת (לא חובה)</div>
              <JudgeSelect name="judge" judges={options} value={judge?.id ?? ''} onChange={setJudgeId} emptyLabel="כל השופטים" />
            </div>
          )}
        </div>
      </div>
    </form>
  );
}
