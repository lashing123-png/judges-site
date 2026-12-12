'use client';

import { useState } from 'react';
import type { InternationalComp } from '@/lib/internationalComps';

// שורות של תחרות בינ״ל (שם, שנה, מיקום). נשלח בטופס כ-JSON בשדה נסתר אחד.
export default function InternationalCompsField({ initial, disabled }: { initial: InternationalComp[]; disabled: boolean }) {
  const [rows, setRows] = useState(() => initial.map((c, i) => ({ ...c, key: i })));
  const [nextKey, setNextKey] = useState(initial.length);
  const upd = (key: number, patch: Partial<InternationalComp>) => setRows((a) => a.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const add = () => {
    setRows((a) => [...a, { key: nextKey, name: '', year: '', location: '' }]);
    setNextKey(nextKey + 1);
  };

  return (
    <div>
      <div className="lbl">השתתפות בתחרויות בינ״ל</div>
      {!disabled && (
        <input type="hidden" name="internationalComps" value={JSON.stringify(rows.map(({ name, year, location }) => ({ name, year, location })))} />
      )}
      {rows.length === 0 && <div className="small muted">לא הוזנו תחרויות בינ״ל</div>}
      <div className="stack" style={{ gap: 8 }}>
        {rows.map((r) => (
          <div key={r.key} className="row" style={{ gap: 8 }}>
            <input className="jud-input" style={{ flex: '2 1 180px', width: 'auto' }} placeholder="שם התחרות" aria-label="שם התחרות הבינ״ל" value={r.name} onChange={(e) => upd(r.key, { name: e.target.value })} disabled={disabled} />
            <input className="jud-input jud-mono" style={{ flex: '0 1 90px', width: 'auto', minWidth: 70 }} inputMode="numeric" maxLength={4} placeholder="שנה" aria-label="שנת התחרות הבינ״ל" value={r.year} onChange={(e) => upd(r.key, { year: e.target.value })} disabled={disabled} />
            <input className="jud-input" style={{ flex: '1 1 130px', width: 'auto' }} placeholder="מיקום" aria-label="מיקום התחרות הבינ״ל" value={r.location} onChange={(e) => upd(r.key, { location: e.target.value })} disabled={disabled} />
            {!disabled && (
              <button type="button" className="jud-btn-ghost sm danger" onClick={() => setRows((a) => a.filter((x) => x.key !== r.key))}>מחיקה</button>
            )}
          </div>
        ))}
      </div>
      {!disabled && (
        <button type="button" className="jud-btn-ghost sm" style={{ marginTop: 8 }} onClick={add}>+ הוספת תחרות בינ״ל</button>
      )}
    </div>
  );
}
