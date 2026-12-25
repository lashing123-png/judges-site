import Link from 'next/link';
import { CERT_OPTIONS, matchesCerts } from '@/lib/certFilter';

// כפתורי סינון לפי הסמכה. כל לחיצה מוסיפה או מסירה הסמכה, בלי להקפיץ את העמוד. מוצגות רק הסמכות שיש למישהו בדוח
export default function CertFilter({ judges, picked, href }: { judges: { roleExperience: string }[]; picked: string[]; href: (certs: string[]) => string }) {
  const options = CERT_OPTIONS.filter((c) => picked.includes(c) || judges.some((j) => matchesCerts(j.roleExperience, [c])));
  if (!options.length) return null;
  const chip = (label: string, on: boolean, to: string[]) => (
    <Link key={label} href={href(to)} scroll={false} prefetch={false} className={`subtab ${on ? 'on' : ''}`} aria-current={on ? 'true' : undefined} style={{ textDecoration: 'none' }}>{label}</Link>
  );
  return (
    <div role="group" aria-label="סינון לפי הסמכה" style={{ marginBottom: 12 }}>
      <div className="lbl">הסמכה (אפשר לבחור כמה)</div>
      <div className="subtabs">
        {chip('כל ההסמכות', !picked.length, [])}
        {options.map((r) => chip(r, picked.includes(r), picked.includes(r) ? picked.filter((x) => x !== r) : [...picked, r]))}
      </div>
    </div>
  );
}
