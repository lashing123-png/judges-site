// תמונת שופט/ת: הדפדפן מקטין ל-JPEG לפני השליחה (components/PhotoField), והשרת מוודא סוג וגודל
export const MAX_PHOTO_BYTES = 1024 * 1024;

// מוצג כשאין תמונה: לוגו איגוד השחייה (מקור: isr.org.il/images/logo.png)
export const NO_PHOTO_LOGO = '/isr-logo.png';

// v משתנה בכל החלפה, כדי שהדפדפן יטען את התמונה החדשה
export const photoSrc = (p: { userId: string; updatedAt: Date }) => `/api/photo/${p.userId}?v=${p.updatedAt.getTime()}`;

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
export function imageType(b: Uint8Array): 'image/jpeg' | 'image/png' | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && PNG.every((x, i) => b[i] === x)) return 'image/png';
  return null;
}
