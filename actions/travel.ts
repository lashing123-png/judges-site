'use server';

import * as XLSX from 'xlsx';
import { prisma } from '@/lib/prisma';
import { assertAdmin } from '@/lib/authz';
import { audit } from '@/lib/audit';
import { run, UserError, type ActionResult } from '@/lib/action';
import { mailReady, sendMail } from '@/lib/mail';
import { fullName } from '@/lib/utils';
import { hasMail } from '@/lib/email';

const MAX_BYTES = 3 * 1024 * 1024;
const show = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

// שליחת דוח החזר הנסיעות לשופט/ת במייל, מחשבון המייל של האתר. נשלח הקובץ שהוכן בעמוד, כדי שלא יחושב שוב.
// הכתובת נלקחת מכרטיס השופט/ת, והקובץ נבדק: אם יש בו מישהו/י אחר/ת, הוא לא נשלח (יש בו כתובות וטלפונים)
export async function sendTravelReport(fd: FormData): Promise<ActionResult> {
  return run(async () => {
    const admin = await assertAdmin();
    if (!mailReady()) throw new UserError('שליחת מיילים לא מוגדרת באתר');
    const [from, to] = ['from', 'to'].map((k) => String(fd.get(k) ?? ''));
    if (![from, to].every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))) throw new UserError('התאריכים לא תקינים');
    const judge = await prisma.user.findUnique({ where: { id: String(fd.get('judgeId') ?? '') } });
    if (!judge) throw new UserError('השופט/ת לא נמצא/ה');
    if (!hasMail(judge.email)) throw new UserError('אין מייל בכרטיס השופט/ת');
    const file = fd.get('file');
    if (!(file instanceof File) || !file.size || file.size > MAX_BYTES) throw new UserError('הקובץ חסר או גדול מדי');
    const content = Buffer.from(await file.arrayBuffer());
    let emails: unknown[] = [];
    try {
      const wb = XLSX.read(content, { type: 'buffer' });
      emails = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]]).map((r) => r['מייל']);
    } catch {
      // לא קובץ אקסל: ייעצר בבדיקה הבאה
    }
    if (!emails.length || emails.some((e) => e !== judge.email)) throw new UserError('הקובץ לא תואם לשופט/ת שנבחר/ה. יש להכין את הדוח מחדש.');

    const period = from === to ? show(from) : `${show(from)} עד ${show(to)}`;
    const lines = [`שלום ${judge.firstName},`, `מצורף דוח החזר הנסיעות שלך לתאריכים ${period}.`, 'שופטי השחייה בישראל'];
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
    try {
      await sendMail({
        to: { name: fullName(judge), address: judge.email },
        subject: `דוח החזר נסיעות ${period}`,
        text: lines.join('\n'),
        html: `<div dir="rtl" lang="he" style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#122629">${lines.map((l) => `<p>${esc(l)}</p>`).join('')}</div>`,
        attachments: [{ filename: `החזרי_נסיעה_${fullName(judge).replace(/[\\/:*?"<>|]/g, '-').trim().replace(/\s+/g, '_')}_${from}_עד_${to}.xlsx`, content }],
      });
    } catch (e) {
      console.error('travel mail failed', e);
      await audit(admin.id, 'שליחת דוח החזר נסיעות במייל נכשלה', `${fullName(judge)}, ${period}`);
      throw new UserError((e as { code?: string })?.code === 'EAUTH' ? 'Gmail דחה את פרטי ההתחברות של האתר. יש לבדוק את GMAIL_USER ואת GMAIL_APP_PASSWORD ב-Vercel.' : 'המייל לא נשלח. כדאי לנסות שוב בעוד כמה דקות.');
    }
    await audit(admin.id, 'שליחת דוח החזר נסיעות במייל', `${fullName(judge)}, ${period}`);
    return `הדוח נשלח אל ${judge.email}`;
  });
}
