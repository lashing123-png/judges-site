'use client';

import { useState } from 'react';

// "יש צורך בלינה" + בחירת לילות. הלילות נשלחים בטופס בשם lodgingNights, ורק כשהלינה מסומנת.
export default function LodgingField({ nights, needed, chosen }: { nights: { id: string; label: string }[]; needed: boolean; chosen: string[] }) {
  const [on, setOn] = useState(needed);
  const [sel, setSel] = useState(() => new Set(chosen));
  const toggle = (id: string, v: boolean) =>
    setSel((s) => {
      const n = new Set(s);
      if (v) n.add(id);
      else n.delete(id);
      return n;
    });
  const all = nights.every((n) => sel.has(n.id));

  return (
    <div>
      <label className="check"><input type="checkbox" name="lodging" checked={on} onChange={(e) => setOn(e.target.checked)} /> יש צורך בלינה</label>
      {on && (
        <div style={{ marginTop: 10 }}>
          <div className="row" style={{ marginBottom: 6 }}>
            <span className="lbl" style={{ marginBottom: 0 }}>באילו לילות?</span>
            <button type="button" className="jud-btn-ghost sm" onClick={() => setSel(new Set(all ? [] : nights.map((n) => n.id)))}>{all ? 'ניקוי הבחירה' : 'כל הלילות'}</button>
          </div>
          <div className="row">
            {nights.map((n) => (
              <label key={n.id} className="opt">
                <input type="checkbox" name="lodgingNights" value={n.id} checked={sel.has(n.id)} onChange={(e) => toggle(n.id, e.target.checked)} /> {n.label}
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
