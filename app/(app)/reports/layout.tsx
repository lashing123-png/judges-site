import type { ReactNode } from 'react';
import Link from 'next/link';
import { requireUser } from '@/lib/authz';

// הלשוניות מוצגות לאדמינים בלבד: לשאר יש רק דוח אחד. העמוד והייצוא של החזרי הנסיעה בודקים הרשאה בעצמם
export default async function ReportsLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  if (!user.isAdmin) return <>{children}</>;
  return (
    <div className="stack">
      <div className="subtabs">
        <Link href="/reports" className="subtab" style={{ textDecoration: 'none' }}>דוחות שופטים</Link>
        <Link href="/reports/travel" className="subtab" style={{ textDecoration: 'none' }}>יצירת דוח החזר נסיעות</Link>
      </div>
      {children}
    </div>
  );
}
