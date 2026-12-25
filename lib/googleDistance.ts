import { prisma } from './prisma';

// מרחק נסיעה ברכב לפי Google Maps (Routes API). המפתח נשמר רק בשרת: GOOGLE_MAPS_API_KEY
export type Distance = { km: number | null; note: string };

const URL_ROUTES = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const PARALLEL = 10;

// Google נותנת 10,000 בקשות בחינם בחודש. האתר עוצר לפני כן, ומשם הדוח ממשיך עם מרחקים משוערים
const MONTHLY_CAP = 9000;
const CAP_NOTE = 'המכסה החינמית של Google Maps לחודש הזה נוצלה';

// שומר מקום ל-n בקשות לפני ששולחים אותן, כך שגם שני דוחות במקביל לא עוברים את המכסה.
// בקשה שנכשלה נספרת גם היא. אם אי אפשר לספור, לא שולחים. חודש החיוב של Google הוא לפי שעון קליפורניה
async function reserve(n: number): Promise<'ok' | 'full' | 'error'> {
  if (n > MONTHLY_CAP) return 'full';
  const month = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }).slice(0, 7);
  try {
    await prisma.mapsUsage.createMany({ data: { month }, skipDuplicates: true });
    // התנאי וההוספה הם פעולה אחת במסד
    const r = await prisma.mapsUsage.updateMany({ where: { month, count: { lte: MONTHLY_CAP - n } }, data: { count: { increment: n } } });
    return r.count ? 'ok' : 'full';
  } catch (e) {
    console.error('MapsUsage', e instanceof Error ? e.message : e);
    return 'error';
  }
}

export const distanceReady = () => !!process.env.GOOGLE_MAPS_API_KEY;

const inIsrael = (a: string) => (/ישראל|israel/i.test(a) ? a : `${a}, ישראל`);

export const directionsLink = (from: string, to: string) =>
  `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', origin: inIsrael(from), destination: inIsrael(to), travelmode: 'driving' })}`;

async function one(from: string, to: string, key: string): Promise<Distance> {
  try {
    const r = await fetch(URL_ROUTES, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'routes.distanceMeters,geocodingResults' },
      body: JSON.stringify({
        origin: { address: inIsrael(from) },
        destination: { address: inIsrael(to) },
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_UNAWARE',
        regionCode: 'IL',
        languageCode: 'he',
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) {
      // בלי הכתובת ובלי המפתח ביומן
      console.error('Google Routes', r.status);
      return { km: null, note: r.status === 401 || r.status === 403 ? 'Google Maps דחה את המפתח' : 'Google Maps לא מצא מסלול' };
    }
    const j = await r.json();
    const m = j.routes?.[0]?.distanceMeters;
    if (typeof m !== 'number') return { km: null, note: 'Google Maps לא מצא מסלול' };
    const notes = [];
    if (j.geocodingResults?.origin?.partialMatch) notes.push('כתובת השופט/ת זוהתה חלקית');
    if (j.geocodingResults?.destination?.partialMatch) notes.push('כתובת הבריכה זוהתה חלקית');
    return { km: Math.round(m / 100) / 10, note: notes.length ? `${notes.join(', ')}: כדאי לבדוק` : '' };
  } catch {
    return { km: null, note: 'לא התקבלה תשובה מ-Google Maps' };
  }
}

// מרחק בכיוון אחד מכל כתובת אל הבריכה. כתובת שחוזרת אצל כמה שופטים נבדקת פעם אחת
export async function distancesTo(to: string, origins: string[]): Promise<Map<string, Distance>> {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  const out = new Map<string, Distance>();
  const list = [...new Set(origins.filter(Boolean))];
  if (!key || !to) return out;
  for (let i = 0; i < list.length; i += PARALLEL) {
    const part = list.slice(i, i + PARALLEL);
    const room = await reserve(part.length);
    if (room !== 'ok') {
      for (const a of list.slice(i)) out.set(a, { km: null, note: room === 'full' ? CAP_NOTE : 'לא ניתן לבדוק את המכסה של Google Maps' });
      break;
    }
    await Promise.all(part.map(async (a) => out.set(a, await one(a, to, key))));
  }
  return out;
}
