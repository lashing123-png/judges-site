import Link from 'next/link';

// כפתורי סינון לפי תפקיד. כל לחיצה מוסיפה או מסירה תפקיד, בלי להקפיץ את העמוד
export default function RoleFilter({ options, picked, href }: { options: string[]; picked: string[]; href: (roles: string[]) => string }) {
  const chip = (label: string, on: boolean, to: string[]) => (
    <Link key={label} href={href(to)} scroll={false} prefetch={false} className={`subtab ${on ? 'on' : ''}`} aria-current={on ? 'true' : undefined} style={{ textDecoration: 'none' }}>{label}</Link>
  );
  return (
    <div role="group" aria-label="סינון לפי תפקיד" style={{ marginBottom: 12 }}>
      <div className="lbl">תפקיד (אפשר לבחור כמה)</div>
      <div className="subtabs">
        {chip('כל התפקידים', !picked.length, [])}
        {options.map((r) => chip(r, picked.includes(r), picked.includes(r) ? picked.filter((x) => x !== r) : [...picked, r]))}
      </div>
    </div>
  );
}
