'use client';

import { useEffect, useState } from 'react';

// כתובת מלאה של קישור פנימי + כפתור העתקה
export default function CopyLink({ path }: { path: string }) {
  const [url, setUrl] = useState(path);
  const [state, setState] = useState<'' | 'ok' | 'err'>('');
  useEffect(() => setUrl(window.location.origin + path), [path]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setState('ok');
    } catch {
      setState('err');
    }
  }
  return (
    <div className="row" style={{ gap: 8 }}>
      <input className="jud-input jud-mono" dir="ltr" readOnly value={url} onFocus={(e) => e.target.select()} aria-label="קישור ההרשמה" style={{ flex: '1 1 260px', width: 'auto', fontSize: 12.5 }} />
      <button type="button" className="jud-btn-primary" onClick={copy}>העתקת קישור הרשמה</button>
      <span className="small muted" role="status">{state === 'ok' ? 'הקישור הועתק' : state === 'err' ? 'ההעתקה נחסמה: אפשר לסמן את הכתובת ולהעתיק' : ''}</span>
    </div>
  );
}
