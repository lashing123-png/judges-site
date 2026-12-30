'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';

// התראה לאדמינים על הרשמות חדשות, בראש כל עמוד. נבדקת שוב במעבר עמוד ובחזרה לחלון (בלי בדיקה קבועה ברקע, שמחזיקה את מסד הנתונים ער)
export default function PendingNotice({ count, name }: { count: number; name: string }) {
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const r = await fetch('/api/pending-users');
        if (r.ok && (await r.json()).count !== count) router.refresh();
      } catch {
        /* אין חיבור: ייבדק בפעם הבאה */
      }
    };
    check();
    window.addEventListener('focus', check);
    return () => window.removeEventListener('focus', check);
  }, [path, count, router]);
  return (
    <div role="status">
      {count > 0 && (
        <div className="notice info" style={{ marginBottom: 18 }}>
          <span>
            <strong>{count === 1 ? 'הרשמה חדשה לאתר: ' : `${count} הרשמות חדשות לאתר`}</strong>
            {count === 1 && <bdi>{name}</bdi>}. {count === 1 ? 'הבקשה ממתינה' : 'הבקשות ממתינות'} לאישור אדמין. <Link href="/admin#pending">לאישור ›</Link>
          </span>
        </div>
      )}
    </div>
  );
}
