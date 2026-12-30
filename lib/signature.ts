import { UserError } from './action';
import { imageType } from './photo';

const MAX_BYTES = 300 * 1024;

// חתימה שצוירה בדפדפן (data URL) -> PNG
export function readSignature(image: unknown) {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/]+=*)$/.exec(String(image));
  const data = Buffer.from(m?.[1] ?? '', 'base64');
  if (imageType(data) !== 'image/png' || data.length > MAX_BYTES) throw new UserError('החתימה לא נקלטה. יש לנקות ולחתום שוב');
  return data;
}
