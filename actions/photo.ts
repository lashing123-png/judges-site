'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { assertUser } from '@/lib/authz';
import { audit } from '@/lib/audit';
import { run, UserError, type ActionResult } from '@/lib/action';
import { fullName } from '@/lib/utils';
import { imageType, MAX_PHOTO_BYTES } from '@/lib/photo';

// כל שופט/ת מחליפ/ה את התמונה של עצמו/ה; מנהל/ת יכול/ה להחליף לכל אחד
async function assertCanEdit(userId: string) {
  const me = await assertUser();
  if (userId !== me.id && !me.isAdmin) throw new UserError('אין הרשאה לפעולה זו');
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) throw new UserError('המשתמש/ת לא נמצא/ה');
  return { me, target };
}

const refresh = (userId: string) => {
  revalidatePath('/profile');
  revalidatePath(`/profile/${userId}`);
};

export async function uploadPhoto(userId: string, fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const { me, target } = await assertCanEdit(String(userId));
    const file = fd.get('photo');
    if (!(file instanceof File) || !file.size) throw new UserError('לא נבחרה תמונה');
    if (file.size > MAX_PHOTO_BYTES) throw new UserError('התמונה גדולה מדי');
    const data = Buffer.from(await file.arrayBuffer());
    // הסוג נקבע לפי תוכן הקובץ, לא לפי השם או מה שהדפדפן הצהיר
    const type = imageType(data);
    if (!type) throw new UserError('אפשר להעלות רק תמונת JPEG או PNG');
    await prisma.userPhoto.upsert({ where: { userId: target.id }, create: { userId: target.id, data, type }, update: { data, type } });
    if (me.id !== target.id) await audit(me.id, 'החלפת תמונת שופט/ת', fullName(target));
    refresh(target.id);
    return 'התמונה נשמרה';
  });
}

export async function removePhoto(userId: string): Promise<ActionResult> {
  return run(async () => {
    const { me, target } = await assertCanEdit(String(userId));
    await prisma.userPhoto.deleteMany({ where: { userId: target.id } });
    if (me.id !== target.id) await audit(me.id, 'הסרת תמונת שופט/ת', fullName(target));
    refresh(target.id);
    return 'התמונה הוסרה';
  });
}
