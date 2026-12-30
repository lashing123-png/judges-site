import { after } from 'next/server';
import { audit } from './audit';
import { hasMail } from './email';
import { mailReady, sendMail } from './mail';
import { prisma } from './prisma';

const MAX_PER_HOUR = 10; // טופס ההרשמה פתוח לכולם: מעבר לזה לא נשלחים מיילים, והבקשות עדיין מופיעות בעמוד הניהול
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const short = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 100);

// מייל לאדמינים שביקשו לדעת על הרשמה עצמית חדשה. נשלח אחרי התשובה לדפדפן: תקלה במייל לא פוגעת בהרשמה
export function alertNewRegistration(u: { firstName: string; lastName: string; email: string; club: string; phone: string }) {
  if (!mailReady()) return;
  after(async () => {
    const name = short(`${u.firstName} ${u.lastName}`);
    try {
      const recent = await prisma.user.count({ where: { status: 'PENDING', createdAt: { gte: new Date(Date.now() - 3_600_000) } } });
      if (recent > MAX_PER_HOUR) return;
      const admins = await prisma.user.findMany({ where: { isAdmin: true, status: 'ACTIVE', signupAlerts: true } });
      const live = process.env.VERCEL_PROJECT_PRODUCTION_URL;
      const base = live ? `https://${live}` : process.env.NEXTAUTH_URL?.replace(/\/$/, '');
      const link = base ? `${base}/admin#pending` : '';
      const rows = [['שם', name], ['אגודה', short(u.club)], ['טלפון', short(u.phone)], ['מייל', short(u.email)]].filter(([, v]) => v);
      const intro = 'התקבלה בקשת הרשמה חדשה לאתר, והיא ממתינה לאישור אדמין.';
      const results = await Promise.allSettled(
        admins.filter((a) => hasMail(a.email)).map((a) =>
          sendMail({
            to: { name: `${a.firstName} ${a.lastName}`, address: a.email },
            subject: `הרשמה חדשה לאתר: ${name}`,
            text: [intro, ...rows.map(([k, v]) => `${k}: ${v}`), link && `לאישור או דחייה: ${link}`, 'שופטי השחייה בישראל'].filter(Boolean).join('\n'),
            html: `<div dir="rtl" lang="he" style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#122629"><p>${intro}</p><p>${rows.map(([k, v]) => `${k}: <b><bdi>${esc(v)}</bdi></b>`).join('<br>')}</p>${link ? `<p><a href="${esc(link)}">לאישור או דחייה</a></p>` : ''}<p style="color:#4B6166">שופטי השחייה בישראל</p></div>`,
          }),
        ),
      );
      const failed = results.find((r) => r.status === 'rejected');
      if (failed) throw failed.reason;
    } catch (e) {
      console.error('registration alert failed', e);
      await audit(null, 'שליחת התראה על הרשמה חדשה נכשלה', name);
    }
  });
}
