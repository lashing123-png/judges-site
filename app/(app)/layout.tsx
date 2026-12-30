import type { ReactNode } from 'react';
import { prisma } from '@/lib/prisma';
import { requireUser, managedCompetitionIds, managesAll } from '@/lib/authz';
import { fullName } from '@/lib/utils';
import { canTeach } from '@/lib/courses';
import Nav from '@/components/Nav';
import PendingNotice from '@/components/PendingNotice';
import { NO_PHOTO_LOGO } from '@/lib/photo';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const managed = await managedCompetitionIds(user);

  // בקשות הרשמה שממתינות לאישור: מספר ליד "ניהול" והתראה בראש העמוד
  const waiting = user.isAdmin ? await prisma.user.findMany({ where: { status: 'PENDING' }, select: { firstName: true, lastName: true } }) : [];

  const items: { href: string; label: string; count?: number }[] = [
    { href: '/profile', label: 'כרטיס שופט/ת' },
    { href: '/competitions', label: 'תחרויות' },
    { href: '/rules', label: 'חוקה ודפי עזר' },
  ];
  if (canTeach(user)) items.push({ href: '/courses', label: 'קורסי שופטים' });
  const head = managesAll(user) || managed.length > 0;
  if (head) items.push({ href: '/head', label: 'שופטים ראשיים' });
  if (head) items.push({ href: '/feedback', label: 'משוב חניכה' });
  if (head) items.push({ href: '/reports', label: 'דו״חות' });
  if (user.isAdmin) items.push({ href: '/admin', label: 'ניהול', count: waiting.length });

  const role = user.isAdmin ? 'מנהל/ת מערכת' : managesAll(user) ? 'שופט/ת ראשי/ת' : managed.length ? 'שופט/ת ראשי/ת (בתחרות משויכת)' : 'שופט/ת';

  return (
    <>
      <header style={{ background: 'var(--header)', color: '#fff' }}>
        <div style={{ maxWidth: 1080, margin: '0 auto', padding: '18px 20px 0' }}>
          <div className="row between hdr-top" style={{ alignItems: 'flex-start' }}>
            <div className="hdr-brand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={NO_PHOTO_LOGO} alt="איגוד השחייה בישראל" width={214} height={86} className="hdr-logo" />
              <div>
                <div className="jud-heading" style={{ fontSize: 21, lineHeight: 1.1 }}>שופטי השחייה בישראל</div>
                <div className="hdr-sub" style={{ fontSize: 12.5, opacity: 0.75 }}>אזור אישי לשופטות ושופטי תחרויות שחייה</div>
              </div>
            </div>
            <div className="hdr-user" style={{ background: 'rgba(255,255,255,.08)', borderRadius: 8, padding: '8px 12px', fontSize: 12.5 }}>
              <div className="hdr-user-lbl" style={{ opacity: 0.75 }}>מחובר/ת כ:</div>
              <div style={{ fontWeight: 600 }}>{fullName(user)} · {role}</div>
            </div>
          </div>
          <Nav items={items} />
        </div>
        <div className="lane-rope" />
      </header>
      <main className="wrap">
        {user.isAdmin && <PendingNotice count={waiting.length} name={waiting.length ? fullName(waiting[0]) : ''} />}
        {children}
      </main>
    </>
  );
}
