import { showMail } from './email';
import * as XLSX from 'xlsx';
import type { TravelDay } from './travel';

// שופט/ת + בריכה אחת
export type TravelLeg = {
  name: string;
  email: string;
  phone: string;
  address: string;
  venue: string;
  days: TravelDay[];
  km: number | null; // כיוון אחד
  source: string; // מאיפה המרחק: Google Maps או משוער
  link: string;
  notes: string[];
};

// מי שלא מקבל/ת החזר בתחרות ליגה (לא שופט/ת ראשי/ת בה)
export type LeagueSkip = { name: string; email: string; competition: string; days: string[] };

const TOTALS = 'סיכום לשופט';
const DETAIL = 'פירוט לפי יום';
const KM = 'מרחקים';
// תעריף ההחזר: שקל לכל ק"מ. נמצא בתא אחד בגיליון הסיכום, ושינוי שלו מעדכן את כל הסכומים
export const SHEKEL_PER_KM = 1;
const RATE = `'${TOTALS}'!$M$1`;
const money = (n: number) => Math.round(n * 100) / 100;
const date = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
// "אליפות ישראל (22/12, 23/12); גביע (05/12)": כל תחרות עם הימים שהשופט/ת השתתף/ה בהם
const compList = (comps: Map<string, Set<string>>) =>
  [...comps].map(([name, days]) => ({ name, days: [...days].sort() })).sort((a, b) => a.days[0].localeCompare(b.days[0])).map((c) => `${c.name} (${c.days.map((d) => date(d).slice(0, 5)).join(', ')})`).join('; ');
const round = (n: number) => Math.round(n * 10) / 10;
const str = (v: string): XLSX.CellObject => ({ t: 's', v });
const num = (v: number): XLSX.CellObject => ({ t: 'n', v });
// נוסחה עם ערך מחושב מראש, כדי שיוצג גם בתוכנות שלא מחשבות בפתיחה. בלי מרחק: ריק
const calc = (f: string, v: number | null): XLSX.CellObject => (v === null ? { t: 's', v: '', f } : { t: 'n', v, f });

// שלושה גיליונות: סיכום לשופט/ת, שורה לכל יום, ומרחקים. הק"מ נמצא רק ב"מרחקים", ותיקון שלו שם מעדכן את כל הדוח
export function travelWorkbook(legs: TravelLeg[], skipped: LeagueSkip[] = []) {
  const detail = [['שם השופט', 'מייל', 'טלפון', 'כתובת השופט', 'תחרות', 'מיקום התחרות', 'תאריך', 'הצגות', 'לינה באותו תאריך', 'הלוך', 'חזור', 'ק"מ לכיוון', 'ק"מ להחזר', 'סכום להחזר (₪)'].map(str)];
  const kms = [['שם השופט', 'כתובת השופט', 'בריכה', 'ק"מ לכיוון', 'בדיקה ב-Google Maps', 'הערות', 'מקור המרחק'].map(str)];
  const judges = new Map<string, { leg: TravelLeg; comps: Map<string, Set<string>>; days: Set<string>; trips: number; km: number; missing: number }>();

  for (const l of legs) {
    const ref = `'${KM}'!$D$${kms.length + 1}`;
    const link: XLSX.CellObject = l.link ? { t: 's', v: 'פתיחת המסלול', l: { Target: l.link } } : str('');
    kms.push([str(l.name), str(l.address), str(l.venue), l.km === null ? str('') : num(l.km), link, str(l.notes.join('. ')), str(l.km === null ? '' : l.source)]);
    const j = judges.get(l.email) ?? { leg: l, comps: new Map<string, Set<string>>(), days: new Set<string>(), trips: 0, km: 0, missing: 0 };
    judges.set(l.email, j);
    for (const d of l.days) {
      const n = Number(d.out) + Number(d.back);
      const r = detail.length + 1;
      const km = l.km === null ? null : round(n * l.km);
      j.days.add(d.day);
      for (const c of d.comps) j.comps.set(c, (j.comps.get(c) ?? new Set<string>()).add(d.day));
      j.trips += n;
      if (km === null) j.missing++;
      else j.km += km;
      detail.push([
        str(l.name), str(showMail(l.email)), str(l.phone), str(l.address), str(d.comps.join(', ')), str(l.venue),
        str(date(d.day)), str(d.sessions.join('; ')), str(d.lodged ? 'כן' : 'לא'), num(Number(d.out)), num(Number(d.back)),
        calc(`IF(${ref}="","",${ref})`, l.km),
        calc(`IF(${ref}="","",ROUND((J${r}+K${r})*${ref},1))`, km),
        calc(`IF(M${r}="","",ROUND(M${r}*${RATE},2))`, km === null ? null : money(km * SHEKEL_PER_KM)),
      ]);
    }
  }

  const col = (c: string) => `'${DETAIL}'!$${c}$2:$${c}$${Math.max(2, detail.length)}`;
  const totals = [['שם השופט', 'מייל', 'טלפון', 'כתובת השופט', 'תחרויות', 'ימי השתתפות', 'נסיעות (כיוון אחד)', 'סה"כ ק"מ להחזר', 'ימים שחסר בהם מרחק', 'סכום להחזר (₪)'].map(str)];
  let sum = 0;
  for (const j of judges.values()) {
    const r = totals.length + 1;
    totals.push([
      str(j.leg.name), str(showMail(j.leg.email)), str(j.leg.phone), str(j.leg.address), str(compList(j.comps)), num(j.days.size), num(j.trips),
      calc(`SUMIF(${col('B')},B${r},${col('M')})`, round(j.km)),
      calc(`COUNTIFS(${col('B')},B${r},${col('M')},"")`, j.missing),
      calc(`ROUND(H${r}*$M$1,2)`, money(round(j.km) * SHEKEL_PER_KM)),
    ]);
    sum += money(round(j.km) * SHEKEL_PER_KM);
  }
  // התעריף והסה"כ לתשלום, ליד הטבלה (מחוץ לטווח הסינון)
  totals[0].push(str(''), str('תעריף לק"מ (₪)'), num(SHEKEL_PER_KM));
  if (totals[1]) totals[1].push(str(''), str('סה"כ לתשלום (₪)'), calc(`SUM(J2:J${totals.length})`, money(sum)));

  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  // widths: עמודות הטבלה (בטווח הסינון); extra: עמודות נוספות מימין לה
  const add = (rows: XLSX.CellObject[][], name: string, widths: number[], extra: number[] = []) => {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [...widths, ...extra].map((wch) => ({ wch }));
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length - 1, c: widths.length - 1 } }) };
    XLSX.utils.book_append_sheet(wb, ws, name);
  };
  add(totals, TOTALS, [20, 28, 14, 30, 50, 13, 18, 16, 20, 16], [4, 16, 10]);
  add(detail, DETAIL, [20, 28, 14, 30, 30, 26, 12, 36, 16, 7, 7, 11, 11, 15]);
  add(kms, KM, [20, 30, 30, 11, 20, 70, 14]);
  if (skipped.length)
    add(
      [
        ['שם השופט', 'מייל', 'תחרות ליגה', 'תאריכים', 'סיבה'].map(str),
        ...skipped.map((s) => [s.name, showMail(s.email), s.competition, s.days.map(date).join(', '), 'בתחרות ליגה ההחזר רק לשופט/ת ראשי/ת'].map(str)),
      ],
      'ליגה - ללא החזר',
      [20, 28, 30, 30, 36],
    );
  return wb;
}
