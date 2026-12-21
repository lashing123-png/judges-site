import towns from './towns.json';

// מרחק משוער בלי שירות חיצוני: מרכז היישוב של השופט/ת אל הבריכה, בקו אווירי כפול מקדם כבישים.
// קואורדינטות היישובים: Wikidata (לפי סמל יישוב של הלמ"ס). אף כתובת לא נשלחת החוצה.

type LatLon = [number, number];
const TOWNS = towns as unknown as Record<string, LatLon>;

// כוונון מול מרחקי נסיעה אמיתיים בין יישובים בישראל
export const ROAD_FACTOR = 1.25; // נמדד מול 355 מסלולים: חציון סטייה 6%, ב-90% מהמקרים עד 13%

// בריכות שהשם שלהן לא כולל יישוב, או שהמיקום שלהן רחוק ממרכז היישוב
// null = שם שלא ברור לאיזה מקום הוא מתכוון: מבקשים להשלים עיר במקום לנחש
const VENUES: [RegExp, LatLon | null, string][] = [
  [/בריכת אפק/, null, ''],
  [/וינגייט|wingate/i, [32.2608, 34.8342], 'מכון וינגייט'],
  [/רמת אביב/, [32.1142, 34.797], 'רמת אביב'],
  [/חוות הנוער הציוני/, [31.7588, 35.2045], 'חוות הנוער הציוני, ירושלים'],
  [/ארמון הנציב/, [31.7767, 35.2342], 'ירושלים'],
  [/אפולוניה/, [32.1936, 34.8067], 'אפולוניה, הרצליה'],
  [/וייסגל|ויצמן/, [31.9075, 34.8092], 'מכון ויצמן, רחובות'],
  [/רעות|מודיעין/, [31.9077, 35.0076], 'מודיעין-מכבים-רעות'],
];

// שמות נפוצים שלא מופיעים כך ברשימה
const ALIASES: Record<string, string> = {
  'תל אביב': 'תל אביב-יפו',
  'תל אביב יפו': 'תל אביב-יפו',
  'ת"א': 'תל אביב-יפו',
  'tel aviv': 'תל אביב-יפו',
  'מודיעין': 'מודיעין מכבים רעות',
  'kiryat tivon': 'קריית טבעון',
  'גבי תקווה': 'גני תקווה',
  'ק. ביאליק': 'קריית ביאליק',
  'ק.ביאליק': 'קריית ביאליק',
  'ק. מוצקין': 'קריית מוצקין',
  'ק.מוצקין': 'קריית מוצקין',
  'ק. אתא': 'קריית אתא',
  'ק.אתא': 'קריית אתא',
};
if (TOWNS['תל אביב-יפו'] === undefined) TOWNS['תל אביב-יפו'] = [32.08, 34.78];

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[׳']/g, "'")
    .replace(/[״"]/g, '"')
    .replace(/[-–־]/g, ' ')
    .replace(/[()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// אינדקס: שם מנורמל -> [קואורדינטות, שם לתצוגה]. שמות קצרים מאוד (2 תווים) לא משמשים, כדי לא להיתפס בתוך שם רחוב
const INDEX = new Map<string, [LatLon, string]>();
for (const [name, ll] of Object.entries(TOWNS)) if (name.length > 2 && !INDEX.has(norm(name))) INDEX.set(norm(name), [ll, name]);
for (const [alias, name] of Object.entries(ALIASES)) if (TOWNS[name]) INDEX.set(norm(alias), [TOWNS[name], name]);
// שמות יישובים שהם גם מילים רגילות בכתובת ("רחוב הרצל", "שדרות רוטשילד"): נחשבים יישוב רק כשאין אחריהם מילה
const ADDRESS_WORDS = new Set(['רחוב', 'שדרות', 'דרך', 'כיכר', 'סמטת', 'שכונת']);
const NAMES = [...INDEX.keys()].sort((a, b) => b.length - a.length);

// היישוב שבכתובת: קודם החלק שאחרי הפסיק האחרון (בלי "ישראל"), ואם לא נמצא, היישוב שמופיע הכי מאוחר בכתובת
export function findTown(address: string): { ll: LatLon; name: string } | null {
  const parts = address.split(',').map((p) => p.trim()).filter((p) => p && !/^(ישראל|israel)$/i.test(p));
  const tryText = (text: string) => {
    const t = ` ${norm(text).replace(/[0-9#/]+/g, ' ')} `;
    let best: { at: number; len: number; key: string } | null = null;
    for (const k of NAMES) {
      const at = t.lastIndexOf(` ${k} `);
      if (at >= 0 && ADDRESS_WORDS.has(k) && t.slice(at + k.length + 2).trim()) continue;
      if (at >= 0 && (!best || at > best.at || (at === best.at && k.length > best.len))) best = { at, len: k.length, key: k };
    }
    return best;
  };
  for (const text of [parts[parts.length - 1] ?? '', parts.join(' ')]) {
    const b = tryText(text);
    if (b) {
      const [ll, name] = INDEX.get(b.key)!;
      return { ll, name };
    }
  }
  return null;
}

export function findVenue(venue: string): { ll: LatLon; name: string } | null {
  for (const [re, ll, name] of VENUES) if (re.test(venue)) return ll && { ll, name };
  return findTown(venue);
}

const rad = (d: number) => (d * Math.PI) / 180;
export function airKm([a1, o1]: LatLon, [a2, o2]: LatLon) {
  const h = Math.sin(rad(a2 - a1) / 2) ** 2 + Math.cos(rad(a1)) * Math.cos(rad(a2)) * Math.sin(rad(o2 - o1) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export type Estimate = { km: number | null; note: string };

export function estimateKm(address: string, venue: string): Estimate {
  const v = findVenue(venue);
  if (!v) return { km: null, note: 'לא זוהה היישוב של הבריכה: כדאי לכתוב בשדה הכתובת גם את שם העיר' };
  const t = findTown(address);
  if (!t) return { km: null, note: 'לא זוהה יישוב בכתובת השופט/ת' };
  // בתוך אותו יישוב: לפחות 3 ק"מ, כי המרחק בין מרכזי יישובים לא אומר כלום שם
  const km = Math.max(3, Math.round(airKm(t.ll, v.ll) * ROAD_FACTOR));
  return { km, note: `מרחק משוער: ${t.name} עד ${v.name}` };
}
