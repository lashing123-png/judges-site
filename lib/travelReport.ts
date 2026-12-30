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

const ROWS = 'סיכום לפי תחרות';
const TOTALS = 'סה"כ לשופט';
const DETAIL = 'פירוט לפי יום';
const KM = 'מרחקים';
// תעריף ההחזר: שקל לכל ק"מ. נמצא בתא אחד בגיליון הסיכום, ושינוי שלו מעדכן את כל הסכומים
export const SHEKEL_PER_KM = 1;
const RATE = `'${ROWS}'!$Q$1`;
const money = (n: number) => Math.round(n * 100) / 100;
const date = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const round = (n: number) => Math.round(n * 10) / 10;
const str = (v: string): XLSX.CellObject => ({ t: 's', v });
const num = (v: number): XLSX.CellObject => ({ t: 'n', v });
// נוסחה עם ערך מחושב מראש, כדי שיוצג גם בתוכנות שלא מחשבות בפתיחה. בלי מרחק: ריק
const calc = (f: string, v: number | null): XLSX.CellObject => (v === null ? { t: 's', v: '', f } : { t: 'n', v, f });

// סיכום: שורה לכל תחרות או קורס של כל שופט/ת. אחריו סה"כ לשופט/ת, פירוט לפי יום ומרחקים.
// הק"מ נמצא רק ב"מרחקים", ותיקון שלו שם מעדכן את כל הדוח. "מס'" מקשר בין שורות הפירוט לשורת הסיכום, גם אחרי מיון
export function travelWorkbook(legs: TravelLeg[], skipped: LeagueSkip[] = []) {
  const kms = [['שם השופט', 'כתובת השופט', 'בריכה', 'ק"מ לכיוון', 'בדיקה ב-Google Maps', 'הערות', 'מקור המרחק'].map(str)];
  type Line = { day: TravelDay; sessions: string; out: number; back: number };
  type Row = { leg: TravelLeg; ref: string; comp: string; lines: Line[]; shared: Set<string> };
  const judges = new Map<string, Row[]>();
  for (const l of legs) {
    const ref = `'${KM}'!$D$${kms.length + 1}`;
    const link: XLSX.CellObject = l.link ? { t: 's', v: 'פתיחת המסלול', l: { Target: l.link } } : str('');
    kms.push([str(l.name), str(l.address), str(l.venue), l.km === null ? str('') : num(l.km), link, str(l.notes.join('. ')), str(l.km === null ? '' : l.source)]);
    const rows = new Map<string, Row>();
    for (const day of l.days)
      day.parts.forEach((p, i) => {
        const row: Row = rows.get(p.key) ?? { leg: l, ref, comp: p.comp, lines: [], shared: new Set() };
        rows.set(p.key, row);
        // שתי תחרויות באותו יום ובאותו מקום הן נסיעה אחת: היא נרשמת רק בשורה של הראשונה
        row.lines.push({ day, sessions: p.sessions.join(', '), out: i ? 0 : Number(day.out), back: i ? 0 : Number(day.back) });
        if (i && (day.out || day.back)) row.shared.add(`${date(day.day).slice(0, 5)}: הנסיעה נרשמה ב${day.parts[0].comp === p.comp ? 'שורה אחרת' : `-${day.parts[0].comp}`}`);
      });
    judges.set(l.email, [...(judges.get(l.email) ?? []), ...rows.values()]);
  }

  const detail = [["מס'", 'שם השופט', 'מייל', 'טלפון', 'כתובת השופט', 'תחרות', 'מיקום התחרות', 'תאריך', 'הצגות', 'לינה באותו תאריך', 'הלוך', 'חזור', 'ק"מ לכיוון', 'ק"מ להחזר', 'סכום להחזר (₪)'].map(str)];
  const summary = [["מס'", 'שם השופט', 'מייל', 'טלפון', 'כתובת השופט', 'תחרות', 'מיקום התחרות', 'תאריכים', 'ימי השתתפות', 'נסיעות (כיוון אחד)', 'ק"מ לכיוון', 'ק"מ להחזר', 'סכום להחזר (₪)', 'הערות'].map(str)];
  const totals = [['שם השופט', 'מייל', 'טלפון', 'תחרויות וקורסים', 'סה"כ ק"מ להחזר', 'שורות שחסר בהן מרחק', 'סכום להחזר (₪)'].map(str)];
  const count = [...judges.values()].reduce((n, rows) => n + rows.length, 0);
  const lines = [...judges.values()].flat().reduce((n, r) => n + r.lines.length, 0);
  const inDetail = (col: string) => `'${DETAIL}'!$${col}$2:$${col}$${lines + 1}`;
  const inRows = (col: string) => `'${ROWS}'!$${col}$2:$${col}$${count + 1}`;
  let sum = 0;
  for (const rows of judges.values()) {
    const { leg: who } = rows[0];
    let total = 0;
    let totalKm = 0;
    rows.sort((a, b) => a.lines[0].day.day.localeCompare(b.lines[0].day.day));
    for (const { leg: l, ref, comp, lines: list, shared } of rows) {
      const no = summary.length;
      const person = [num(no), str(l.name), str(showMail(l.email)), str(l.phone), str(l.address), str(comp), str(l.venue)];
      let km = 0;
      for (const d of list) {
        const r = detail.length + 1;
        const dayKm = l.km === null ? null : round((d.out + d.back) * l.km);
        km += dayKm ?? 0;
        detail.push([
          ...person, str(date(d.day.day)), str(d.sessions), str(d.day.lodged ? 'כן' : 'לא'), num(d.out), num(d.back),
          calc(`IF(${ref}="","",${ref})`, l.km),
          calc(`IF(${ref}="","",ROUND((K${r}+L${r})*${ref},1))`, dayKm),
          calc(`IF(N${r}="","",ROUND(N${r}*${RATE},2))`, dayKm === null ? null : money(dayKm * SHEKEL_PER_KM)),
        ]);
      }
      km = round(km);
      const r = summary.length + 1;
      const pay = money(km * SHEKEL_PER_KM);
      summary.push([
        ...person, str(list.map((d) => date(d.day.day)).join(', ')), num(list.length),
        calc(`SUMIF(${inDetail('A')},A${r},${inDetail('K')})+SUMIF(${inDetail('A')},A${r},${inDetail('L')})`, list.reduce((n, d) => n + d.out + d.back, 0)),
        calc(`IF(${ref}="","",${ref})`, l.km),
        calc(`IF(${ref}="","",ROUND(SUMIF(${inDetail('A')},A${r},${inDetail('N')}),1))`, l.km === null ? null : km),
        calc(`IF(L${r}="","",ROUND(L${r}*${RATE},2))`, l.km === null ? null : pay),
        str([l.km === null ? 'חסר מרחק' : '', ...shared].filter(Boolean).join('. ')),
      ]);
      totalKm += km;
      total += pay;
    }
    // לפי שם ומייל ביחד, גם כשאין מייל בכרטיס
    const r = totals.length + 1;
    const mine = `(${inRows('B')}=A${r})*(${inRows('C')}=B${r})`;
    totals.push([
      str(who.name), str(showMail(who.email)), str(who.phone), num(rows.length),
      calc(`SUMPRODUCT(${mine},${inRows('L')})`, round(totalKm)),
      calc(`SUMPRODUCT(${mine}*(${inRows('L')}=""))`, rows.filter((x) => x.leg.km === null).length),
      calc(`SUMPRODUCT(${mine},${inRows('M')})`, money(total)),
    ]);
    sum += total;
  }
  // התעריף והסה"כ לתשלום, ליד הטבלה (מחוץ לטווח הסינון)
  summary[0].push(str(''), str('תעריף לק"מ (₪)'), num(SHEKEL_PER_KM));
  if (summary[1]) summary[1].push(str(''), str('סה"כ לתשלום (₪)'), calc(`SUM(M2:M${summary.length})`, money(sum)));

  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  // widths: עמודות הטבלה (בטווח הסינון); extra: עמודות נוספות מימין לה
  const add = (rows: XLSX.CellObject[][], name: string, widths: number[], extra: number[] = []) => {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [...widths, ...extra].map((wch) => ({ wch }));
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length - 1, c: widths.length - 1 } }) };
    XLSX.utils.book_append_sheet(wb, ws, name);
  };
  add(summary, ROWS, [6, 20, 28, 14, 30, 36, 28, 30, 13, 18, 11, 12, 16, 44], [4, 16, 10]);
  add(totals, TOTALS, [20, 28, 14, 16, 16, 20, 16]);
  add(detail, DETAIL, [6, 20, 28, 14, 30, 36, 28, 12, 36, 16, 7, 7, 11, 11, 15]);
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
