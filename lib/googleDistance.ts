// מרחק נסיעה ברכב לפי Google Maps (Routes API). המפתח נשמר רק בשרת: GOOGLE_MAPS_API_KEY
export type Distance = { km: number | null; note: string };

const URL_ROUTES = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const PARALLEL = 10;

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
  for (let i = 0; i < list.length; i += PARALLEL)
    await Promise.all(list.slice(i, i + PARALLEL).map(async (a) => out.set(a, await one(a, to, key))));
  return out;
}
