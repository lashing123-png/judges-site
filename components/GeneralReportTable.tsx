'use client';

import { REPORT_ROLES } from '@/lib/constants';
import { SortTh, useTableSort } from './tableSort';

export type GeneralRow = { id: string; name: string; club: string; counts: Record<string, number>; total: number; competitions: number };

// דוח שופטים כללי: אפשר למיין לפי שם, כל תפקיד, סה״כ תפקידים וכמות תחרויות.
// השורות מגיעות ממוינות לפי שם, ולכן בשוויון הסדר נשאר א-ב. החיפוש (TableSearch) עובד על data-search.
export default function GeneralReportTable({ rows }: { rows: GeneralRow[] }) {
  const sort = useTableSort<string>('name');
  const shown = sort.sort(rows, (r, k) => (k === 'name' ? r.name : k === 'total' ? r.total : k === 'competitions' ? r.competitions : r.counts[k] ?? 0));
  const num = { textAlign: 'center' as const };
  return (
    <table className="jud-table wrap-th" style={{ minWidth: 980 }}>
      <thead>
        <tr>
          <SortTh k="name" label="שם השופט" sort={sort} />
          {REPORT_ROLES.map((r) => (<SortTh key={r} k={r} label={r} sort={sort} first="desc" />))}
          <SortTh k="total" label="סה״כ תפקידים" sort={sort} first="desc" />
          <SortTh k="competitions" label="סה״כ תחרויות" sort={sort} first="desc" />
        </tr>
      </thead>
      <tbody>
        {shown.map((row) => (
          <tr key={row.id} data-search={`${row.name} ${row.club}`}>
            <td style={{ fontWeight: 600 }}>{row.name}</td>
            {REPORT_ROLES.map((r) => (<td key={r} className="jud-mono muted" style={num}>{row.counts[r] || ''}</td>))}
            <td className="jud-mono" style={{ ...num, fontWeight: 700, color: 'var(--link)' }}>{row.total}</td>
            <td className="jud-mono" style={{ ...num, fontWeight: 700, color: 'var(--link)' }}>{row.competitions}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
