'use client';

import { useEffect } from 'react';

// בטלפון טבלאות עם class="cards" מוצגות ככרטיסים: כל תא מקבל את שם העמודה שלו (data-label) מכותרת הטבלה.
// רץ פעם אחת לכל האתר ועוקב אחרי שורות חדשות (חיפוש, מיון, ניווט).
function label(root: ParentNode) {
  for (const t of root.querySelectorAll<HTMLTableElement>('table.cards')) {
    const heads = [...t.querySelectorAll('thead th')].map((th) => (th.textContent ?? '').replace(/[↕▲▼]/g, '').trim());
    for (const tr of t.querySelectorAll('tbody tr'))
      [...tr.children].forEach((td, i) => {
        const l = (td as HTMLTableCellElement).colSpan > 1 ? '' : heads[i] ?? '';
        if (td.getAttribute('data-label') !== l) td.setAttribute('data-label', l);
      });
  }
}

export default function CardLabels() {
  useEffect(() => {
    label(document);
    let queued = false;
    const obs = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        label(document);
      });
    });
    obs.observe(document.body, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, []);
  return null;
}
