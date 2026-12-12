// השתתפות בתחרויות בינ״ל: נשמר בעמודת internationalComps כ-JSON. טקסט חופשי ישן (תחרות בכל שורה) עדיין נקרא.
export type InternationalComp = { name: string; year: string; location: string };

const clean = (v: unknown) => String(v ?? '').trim();

function fromJson(s: string): InternationalComp[] | null {
  try {
    const v = JSON.parse(s);
    if (!Array.isArray(v)) return null;
    return v
      .map((x) => ({ name: clean(x?.name), year: clean(x?.year), location: clean(x?.location) }))
      .filter((x) => x.name || x.year || x.location);
  } catch {
    return null;
  }
}

export function parseInternationalComps(s: string): InternationalComp[] {
  return (
    fromJson(s) ??
    s
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        // "אליפות העולם לנוער 2023" -> שם + שנה
        const m = line.match(/^(.+?)[\s,(-]+((?:19|20)\d{2})\)?$/);
        return m ? { name: m[1], year: m[2], location: '' } : { name: line, year: '', location: '' };
      })
  );
}

// מחזיר הודעת שגיאה, או null אם הכול תקין
export function internationalCompsError(list: InternationalComp[]): string | null {
  for (const c of list) {
    if (!c.name) return 'יש להזין שם לכל תחרות בינ״ל';
    if (c.year && !/^(19|20)\d{2}$/.test(c.year)) return `שנה לא תקינה בתחרות "${c.name}" (יש להזין 4 ספרות)`;
  }
  return null;
}

export const serializeInternationalComps = (list: InternationalComp[]) => (list.length ? JSON.stringify(list) : '');
