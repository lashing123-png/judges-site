'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import PoolMap, { type AssignedInfo } from './PoolMap';
import type { Position } from '@/lib/poolLayout';
import { ROLE_OPTIONS, TIMER_ROLE, VOLUNTEER_ID as VOLUNTEER, VOLUNTEER_LABEL, isCertifiedFor, isTraineeRole, trainingLabel } from '@/lib/constants';
import { assignPosition } from '@/actions/head';
import ClubSelect from './ClubSelect';
import JudgeSelect from './JudgeSelect';

type Assigned = Record<string, AssignedInfo & { judgeId: string | null; role: string; volunteerClub?: string }>;

// לכל שופט/ת: הסמכות, ולכל תפקיד: מספר פעמים ותאריך אחרון (YYYY-MM-DD) מההיסטוריה ומשיבוצים קודמים באתר
export type JudgeStats = { certs: string[]; roles: Record<string, { count: number; last: string }> };

const monthYear = (d: string) => (d ? `${d.slice(5, 7)}/${d.slice(0, 4)}` : '');

// המלצה: קודם מי שיש לו/ה הסמכה לתפקיד, אחר כך לפי ניסיון בתפקיד (מספר פעמים), ובשוויון מי ששובץ/ה בו לאחרונה
function recommend(role: string, judges: { id: string; name: string }[], stats: Record<string, JudgeStats>) {
  return judges
    .map((j) => {
      const s = stats[j.id];
      const certified = !!s && isCertifiedFor(role, s.certs);
      const exp = s?.roles[role] ?? { count: 0, last: '' };
      return { ...j, certified, count: exp.count, last: exp.last };
    })
    .filter((x) => x.certified || x.count > 0)
    .sort((a, b) => Number(b.certified) - Number(a.certified) || b.count - a.count || b.last.localeCompare(a.last));
}

export default function SessionMap(props: {
  competitionId: string;
  sessionId: string;
  title: string;
  positions: Position[];
  laneCount: number;
  assigned: Assigned;
  present: { id: string; name: string; club?: string }[];
  stats?: Record<string, JudgeStats>;
  readOnly?: boolean; // צפייה בלבד: בלי פתיחת חלון השיבוץ
}) {
  const { competitionId, sessionId, title, positions, laneCount, assigned, present, stats = {}, readOnly = false } = props;
  const router = useRouter();
  const [open, setOpen] = useState<Position | null>(null);
  const [judge, setJudge] = useState('');
  const [club, setClub] = useState(''); // האגודה של המתנדב מהקהל
  const [role, setRole] = useState('');
  const [err, setErr] = useState('');
  const [extra, setExtra] = useState<string[]>([]); // עמדות נוספות לאותו/ה שופט/ת, בשמירה אחת
  const [pending, start] = useTransition();
  // אותו/ה שופט/ת יכול/ה להיות משובץ/ת בכמה עמדות באותה הצגה, בלי הגבלה. מציגים רק לידיעה בכמה עמדות אחרות
  const otherSpots = (judgeId: string) => Object.entries(assigned).filter(([pos, a]) => a.judgeId === judgeId && pos !== open?.id).length;
  const spotsLabel = (n: number) => (n === 1 ? 'משובץ/ת בעוד עמדה' : `משובץ/ת בעוד ${n} עמדות`);

  // שאר העמדות במפה, מודדי הזמנים בסוף כי הם רבים
  const isTimer = (p: Position) => p.id.startsWith('timer-');
  const others = positions.filter((p) => p.id !== open?.id).sort((a, b) => Number(isTimer(a)) - Number(isTimer(b)));

  function pick(p: Position) {
    const a = assigned[p.id];
    setJudge(a ? a.judgeId ?? VOLUNTEER : '');
    setClub(a?.volunteerClub ?? '');
    setRole(a?.role ?? p.defaultRole);
    setExtra([]);
    setErr('');
    setOpen(p);
  }

  function save(clear: boolean) {
    if (!open) return;
    start(async () => {
      const r = await assignPosition({
        competitionId,
        sessionId,
        positionId: open.id,
        judgeId: clear || judge === VOLUNTEER ? null : judge || null,
        volunteer: !clear && judge === VOLUNTEER,
        volunteerClub: club,
        role,
        extra: clear || judge === VOLUNTEER ? [] : extra,
      });
      if (!r.ok) setErr(r.message);
      else {
        setOpen(null);
        router.refresh();
      }
    });
  }

  return (
    <div>
      <PoolMap positions={positions} laneCount={laneCount} title={title} assigned={assigned} onPick={readOnly ? undefined : pick} />
      <p className="small muted" style={{ marginTop: 6 }}>
        אפשר לגלול את המפה בצדדים במסך צר.{!readOnly && ' הקישו על עמדה כדי לשבץ או להחליף שופט/ת.'}
        {' '}<span className="trainee-key assigned-key" aria-hidden="true" /> ירוק: עמדה מאוישת.
        {positions.some((p) => isTraineeRole(p.defaultRole)) && <> <span className="trainee-key" aria-hidden="true" /> סגול: עמדות חניכה (שופט/ת ראשי/ת, מזניק/ה, סגנון ומציב/ה).</>}
      </p>
      {open && (
        <div className="modal-ov" onClick={() => setOpen(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h4 className="jud-heading" style={{ fontSize: 16, marginBottom: 4 }}>{open.label}</h4>
            <div className="small muted" style={{ marginBottom: 12 }}>
              {title}
              {assigned[open.id] && <> · משובץ/ת: <b className={isTraineeRole(assigned[open.id].role) ? 'trainee-name' : 'assigned-name'}>{assigned[open.id].name}</b></>}
            </div>
            <div style={{ marginBottom: 12 }}>
              <label className="lbl">תפקיד</label>
              <select className="jud-input" value={role} onChange={(e) => setRole(e.target.value)}>
                {ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <label className="lbl">שופט/ת בעמדה זו</label>
            <button
              type="button"
              className={`jud-btn-ghost sm ${judge === VOLUNTEER ? 'on' : ''}`}
              style={{ display: 'block', width: '100%', textAlign: 'start', marginBottom: 10, fontWeight: judge === VOLUNTEER ? 700 : 500 }}
              aria-pressed={judge === VOLUNTEER}
              onClick={() => setJudge(judge === VOLUNTEER ? '' : VOLUNTEER)}
            >
              {judge === VOLUNTEER ? '✓ ' : ''}{VOLUNTEER_LABEL} <span className="small muted" style={{ fontWeight: 400 }}>(ללא שם)</span>
            </button>
            {judge === VOLUNTEER && <div style={{ marginBottom: 12 }}><ClubSelect value={club} onChange={setClub} /></div>}
            {present.length === 0 ? (
              <div className="small muted" style={{ background: 'var(--lock-tint)', borderRadius: 6, padding: '8px 10px' }}>
                אין שופטים רשומים ונוכחים להצגה זו. אפשר להוסיף שופט/ת דרך "הוספת שופט/ת ללא רישום מראש".
              </div>
            ) : (
              <>
                {(() => {
                  const all = recommend(role, present, stats);
                  // מודדי זמנים: צריך הרבה, ולכן כל המתאימים בטבלה, והפנויים בהצגה קודם
                  if (role === TIMER_ROLE && all.length > 0) {
                    const rows = [...all].sort((a, b) => Number(otherSpots(a.id) > 0) - Number(otherSpots(b.id) > 0));
                    const free = rows.filter((r) => otherSpots(r.id) === 0).length;
                    return (
                      <div style={{ marginBottom: 10 }}>
                        <div className="lbl">מתאימים לתפקיד {role} ({rows.length}, מהם {free} פנויים)</div>
                        <div className="rec-table">
                          <table className="jud-table">
                            <thead><tr><th>שם</th><th>פעמים</th><th>אחרון</th><th>בהצגה זו</th></tr></thead>
                            <tbody>
                              {rows.map((r) => {
                                const n = otherSpots(r.id);
                                return (
                                  <tr key={r.id} className={judge === r.id ? 'on' : undefined} onClick={() => setJudge(r.id)}>
                                    <td><button type="button" className="rec-pick" aria-pressed={judge === r.id}>{judge === r.id ? '✓ ' : ''}{r.name}{r.certified ? ' ★' : ''}</button></td>
                                    <td className="jud-mono">{r.count || '—'}</td>
                                    <td className="jud-mono">{monthYear(r.last) || '—'}</td>
                                    <td>{n === 0 ? 'פנוי/ה' : <span className="assigned-name">{n === 1 ? 'עמדה אחת' : `${n} עמדות`}</span>}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  }
                  const recs = all.slice(0, 5);
                  return (
                    <div style={{ marginBottom: 10 }}>
                      <div className="lbl">מומלצים לתפקיד {role}</div>
                      {recs.length === 0 ? (
                        <div className="small muted">אין בין הנוכחים שופט/ת עם הסמכה או ניסיון קודם בתפקיד הזה.</div>
                      ) : (
                        <div className="stack" style={{ gap: 6 }}>
                          {recs.map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              className={`jud-btn-ghost sm ${judge === r.id ? 'on' : ''}`}
                              style={{ justifyContent: 'space-between', display: 'flex', width: '100%', textAlign: 'start', fontWeight: judge === r.id ? 700 : 500 }}
                              onClick={() => setJudge(r.id)}
                            >
                              <span>{judge === r.id ? '✓ ' : ''}{r.name}</span>
                              <span className="small muted" style={{ fontWeight: 400 }}>
                                {[r.certified && !isTraineeRole(role) && 'הסמכה', trainingLabel(stats[r.id]?.certs ?? []), r.count > 0 && `${r.count} פעמים בתפקיד`, r.last && `אחרון ${monthYear(r.last)}`, otherSpots(r.id) > 0 && spotsLabel(otherSpots(r.id))].filter(Boolean).join(' · ')}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
                <JudgeSelect
                  value={judge === VOLUNTEER ? '' : judge}
                  onChange={setJudge}
                  emptyLabel="— ללא —"
                  judges={present.map((j) => ({
                    id: j.id,
                    name: j.name,
                    extra: j.club,
                    note:
                      (stats[j.id] && isCertifiedFor(role, stats[j.id].certs) ? ' ★' : '') +
                      (trainingLabel(stats[j.id]?.certs ?? []) && ` · ${trainingLabel(stats[j.id]?.certs ?? [])}`) +
                      (otherSpots(j.id) > 0 ? ` (${spotsLabel(otherSpots(j.id))})` : ''),
                  }))}
                />
                <div className="small muted" style={{ marginTop: 4 }}>★ = הסמכה לתפקיד לפי כרטיס השופט/ת.</div>
              </>
            )}
            {judge && judge !== VOLUNTEER && (
              <fieldset style={{ border: 0, padding: 0, margin: '16px 0 0' }}>
                <legend className="lbl">תפקידים נוספים לאותו/ה שופט/ת{extra.length > 0 && ` (נבחרו ${extra.length})`}</legend>
                <div className="small muted" style={{ marginBottom: 6 }}>אפשר לסמן כמה שרוצים, למשל גם סגנון וגם מסלול.</div>
                <div className="stack extra-spots">
                  {others.map((p) => {
                    const a = assigned[p.id];
                    const mine = a?.judgeId === judge;
                    return (
                      <label key={p.id} className={`opt ${mine || extra.includes(p.id) ? 'on' : ''}`} style={a ? { opacity: 0.65, cursor: 'default' } : undefined}>
                        <input
                          type="checkbox"
                          disabled={!!a}
                          checked={mine || (!a && extra.includes(p.id))}
                          onChange={(e) => setExtra((x) => (e.target.checked ? [...x, p.id] : x.filter((id) => id !== p.id)))}
                        />
                        <span>{p.label}{a && <span className="small muted"> · {mine ? 'כבר משובץ/ת כאן' : <span className={isTraineeRole(a.role) ? 'trainee-name' : 'assigned-name'}>{a.name}</span>}</span>}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}
            {err && <div className="msg err">{err}</div>}
            <div className="row" style={{ marginTop: 18, justifyContent: 'flex-end' }}>
              {assigned[open.id] && (
                <button className="jud-btn-ghost danger" disabled={pending} onClick={() => save(true)}>פינוי עמדה</button>
              )}
              <button className="jud-btn-ghost" onClick={() => setOpen(null)}>ביטול</button>
              <button className="jud-btn-primary" disabled={pending || !judge} onClick={() => save(false)}>שמירה</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
