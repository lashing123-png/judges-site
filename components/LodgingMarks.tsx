'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { setLodging } from '@/actions/head';
import { matchesSearch } from './tableSort';

type Judge = { id: string; name: string; club: string; lodged: boolean; nights: string };

// סימון מי קיבל/ה לינה, לכל הרשומים לתחרות יחד. נשמרים רק הסימונים ששונו כאן
export default function LodgingMarks({ competitionId, judges }: { competitionId: string; judges: Judge[] }) {
  const router = useRouter();
  const [changed, setChanged] = useState<Record<string, boolean>>({});
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();
  const on = (j: Judge) => changed[j.id] ?? j.lodged;
  const diff = judges.filter((j) => on(j) !== j.lodged);
  const shown = judges.filter((j) => matchesSearch(q, [j.name, j.club]));

  function save() {
    start(async () => {
      const r = await setLodging({ competitionId, add: diff.filter(on).map((j) => j.id), remove: diff.filter((j) => !on(j)).map((j) => j.id) });
      setMsg(r);
      if (r.ok) setChanged({});
      router.refresh();
    });
  }

  return (
    <div>
      <div className="row" style={{ marginBottom: 8 }}>
        <input className="jud-input" style={{ flex: '1 1 220px' }} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש לפי שם או אגודה" aria-label="חיפוש שופט/ת לסימון לינה" />
        <span className="small muted" role="status">קיבלו לינה: {judges.filter(on).length} מתוך {judges.length}</span>
      </div>
      <div className="stack extra-spots" style={{ maxHeight: 420 }}>
        {shown.map((j) => (
          <label key={j.id} className={`opt ${on(j) ? 'on' : ''}`}>
            <input
              type="checkbox"
              checked={on(j)}
              disabled={pending}
              onChange={(e) => {
                setMsg(null);
                setChanged({ ...changed, [j.id]: e.target.checked });
              }}
            />
            <span>{j.name}{j.nights && on(j) && <span className="small muted"> · {j.nights}</span>}</span>
          </label>
        ))}
        {shown.length === 0 && <div className="small muted">לא נמצאו שופטים</div>}
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <button type="button" className="jud-btn-primary" disabled={pending || !diff.length} onClick={save}>{pending ? '...' : diff.length ? `שמירת הלינות (שינויים: ${diff.length})` : 'שמירת הלינות'}</button>
        {msg && <div className={`msg ${msg.ok ? 'ok' : 'err'}`} role="status">{msg.message}</div>}
      </div>
    </div>
  );
}
