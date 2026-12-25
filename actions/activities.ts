'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { assertAdmin } from '@/lib/authz';
import { audit } from '@/lib/audit';
import { run, UserError, type ActionResult } from '@/lib/action';
import { internationalCompsError } from '@/lib/internationalComps';
import { activityLabel, cleanActivity, withActivity, type Activity } from '@/lib/activities';

const CHANGED = 'הכרטיסים עודכנו בינתיים, ושום דבר לא נשמר. יש לנסות שוב';

// מוסיף או מסיר את הפעילות בכרטיסים שנבחרו. הכול או כלום, ובלי לדרוס עריכה שנעשתה במקביל
async function apply(judgeIds: string[], a: Activity, present: boolean) {
  const users = await prisma.user.findMany({ where: { id: { in: judgeIds } }, select: { id: true, courses: true, internationalComps: true } });
  if (users.length !== judgeIds.length) throw new UserError('חלק מהשופטים לא נמצאו. יש לרענן את העמוד');
  // כרטיסים עם אותו תוכן מתעדכנים יחד
  const groups = new Map<string, { ids: string[]; old: { courses: string; internationalComps: string }; data: object }>();
  for (const { id, ...old } of users) {
    const data = withActivity(old, a, present);
    if (!data) continue;
    const k = JSON.stringify(old);
    const g = groups.get(k);
    if (g) g.ids.push(id);
    else groups.set(k, { ids: [id], old, data });
  }
  await prisma.$transaction(async (tx) => {
    for (const g of groups.values()) {
      const r = await tx.user.updateMany({ where: { id: { in: g.ids }, ...g.old }, data: g.data });
      if (r.count !== g.ids.length) throw new UserError(CHANGED);
    }
  });
  revalidatePath('/admin/activities');
  revalidatePath('/profile', 'layout');
  return [...groups.values()].reduce((n, g) => n + g.ids.length, 0);
}

export async function addActivity(input: Activity & { judgeIds: string[] }): Promise<ActionResult> {
  return run(async () => {
    const me = await assertAdmin();
    const a = cleanActivity(input);
    const ids = [...new Set((Array.isArray(input.judgeIds) ? input.judgeIds : []).map(String))];
    if (!a.name) throw new UserError('יש להזין שם');
    if (a.name.length > 200 || a.location.length > 120) throw new UserError('הטקסט ארוך מדי');
    const bad = internationalCompsError([a]);
    if (bad) throw new UserError('שנה לא תקינה (יש להזין 4 ספרות)');
    if (!ids.length) throw new UserError('יש לבחור לפחות שופט/ת אחד/ת');
    const n = await apply(ids, a, true);
    if (!n) return 'כל מי שנבחרו כבר רשומים בפעילות הזאת';
    await audit(me.id, a.kind === 'intl' ? 'הוספת תחרות בינ״ל לכרטיסים' : 'הוספת קורס/סמינר לכרטיסים', `${activityLabel(a)} (${n} שופטים)`);
    const had = ids.length - n;
    return `נוסף ל${n === 1 ? 'כרטיס אחד' : `-${n} כרטיסים`}${had ? `. ${had} כבר היו רשומים` : ''}`;
  });
}

export async function removeFromActivity(input: Activity & { judgeId: string }): Promise<ActionResult> {
  return run(async () => {
    const me = await assertAdmin();
    const a = cleanActivity(input);
    if (await apply([String(input.judgeId)], a, false)) {
      const u = await prisma.user.findUnique({ where: { id: String(input.judgeId) }, select: { firstName: true, lastName: true } });
      await audit(me.id, a.kind === 'intl' ? 'הסרת תחרות בינ״ל מכרטיס' : 'הסרת קורס/סמינר מכרטיס', `${activityLabel(a)}, ${u?.firstName} ${u?.lastName}`);
    }
    return 'הוסר מהכרטיס';
  });
}
