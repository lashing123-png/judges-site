'use client';

import { useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { setJudgePositions } from '@/actions/head';
import { isCertifiedFor, isTraineeRole } from '@/lib/constants';
import type { Position } from '@/lib/poolLayout';
import { matchesSearch } from './tableSort';

// שיבוץ מרשימת הנוכחות: בוחרים לשופט/ת אחד/ת את כל העמדות שלו/ה בהצגה
export default function JudgeSpots({ competitionId, sessionId, title, judge, positions, assigned, certs }: {
  competitionId: string;
  sessionId: string;
  title: string;
  judge: { id: string; name: string };
  positions: Position[];
  assigned: Record<string, { name: string; judgeId: string | null; role: string }>;
  certs: string[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [base, setBase] = useState<string[]>([]); // העמדות שהוצגו בפתיחה: משנים רק מה שסומן או בוטל בחלון, גם אם הרשימה התעדכנה בינתיים
  const [picked, setPicked] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  const [pending, start] = useTransition();
  const mine = positions.filter((p) => assigned[p.id]?.judgeId === judge.id).map((p) => p.id);
  const add = picked.filter((id) => !base.includes(id));
  const remove = base.filter((id) => !picked.includes(id));

  // קודם העמדות שמתאימות להסמכות בכרטיס, ומודדי הזמנים בסוף כי הם רבים
  const rank = (p: Position) => (isCertifiedFor(p.defaultRole, certs) ? 0 : 2) + (p.id.startsWith('timer-') ? 1 : 0);
  const shown = positions.filter((p) => matchesSearch(q, [p.label, p.defaultRole])).sort((a, b) => rank(a) - rank(b));

  function save() {
    start(async () => {
      const r = await setJudgePositions({ competitionId, sessionId, judgeId: judge.id, add, remove });
      if (r.ok) setOpen(false);
      else setErr(r.message);
      router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        className="jud-btn-ghost sm"
        style={{ marginTop: 4 }}
        disabled={pending} // עד שהרשימה מתעדכנת אחרי שמירה, אחרת ייפתח מצב ישן
        aria-label={`שיבוץ ${judge.name} לתפקידים`}
        onClick={() => {
          setBase(mine);
          setPicked(mine);
          setQ('');
          setErr('');
          setOpen(true);
        }}
      >
        {pending ? '...' : mine.length ? 'שינוי שיבוץ' : 'שיבוץ לתפקיד'}
      </button>
      {open &&
        createPortal(
          <div className="modal-ov" onClick={() => setOpen(false)}>
            <div className="modal" role="dialog" aria-modal="true" aria-label={`שיבוץ ${judge.name}`} onClick={(e) => e.stopPropagation()}>
              <h4 className="jud-heading" style={{ fontSize: 16, marginBottom: 4 }}>שיבוץ: {judge.name}</h4>
              <div className="small muted" style={{ marginBottom: 12 }}>{title}. אפשר לסמן כמה תפקידים.</div>
              <input className="jud-input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש תפקיד" aria-label="חיפוש תפקיד" />
              <div className="stack extra-spots" style={{ marginTop: 8, maxHeight: '42vh' }}>
                {shown.map((p) => {
                  const a = assigned[p.id];
                  const taken = !!a && a.judgeId !== judge.id;
                  return (
                    <label key={p.id} className={`opt ${picked.includes(p.id) ? 'on' : ''}`} style={taken ? { opacity: 0.65, cursor: 'default' } : undefined}>
                      <input
                        type="checkbox"
                        disabled={taken}
                        checked={!taken && picked.includes(p.id)}
                        onChange={(e) => setPicked((x) => (e.target.checked ? [...x, p.id] : x.filter((id) => id !== p.id)))}
                      />
                      <span>
                        {p.label}{isCertifiedFor(p.defaultRole, certs) && ' ★'}
                        {taken && <span className="small muted"> · <span className={isTraineeRole(a.role) ? 'trainee-name' : 'assigned-name'}>{a.name}</span></span>}
                      </span>
                    </label>
                  );
                })}
                {shown.length === 0 && <div className="small muted">לא נמצאו תפקידים</div>}
              </div>
              <div className="small muted" style={{ marginTop: 4 }}>★ = מתאים לפי כרטיס השופט/ת. עמדה תפוסה אפשר להחליף מהמפה.</div>
              {err && <div className="msg err">{err}</div>}
              <div className="row" style={{ marginTop: 16, justifyContent: 'flex-end' }}>
                <button type="button" className="jud-btn-ghost" onClick={() => setOpen(false)}>ביטול</button>
                <button type="button" className="jud-btn-primary" disabled={pending || (!add.length && !remove.length)} onClick={save}>{pending ? '...' : 'שמירה'}</button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
