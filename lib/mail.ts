import nodemailer from 'nodemailer';

// שליחת מייל מחשבון Gmail: GMAIL_USER + GMAIL_APP_PASSWORD (סיסמת אפליקציה, לא סיסמת החשבון). בלעדיהם האתר לא שולח מיילים.
// SMTP_HOST / SMTP_PORT: רק למעבר לשרת דואר אחר
export const mailReady = () => !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);

export async function sendMail(m: { to: { name: string; address: string }; subject: string; text: string; html: string; attachments?: { filename: string; content: Buffer }[] }) {
  const user = process.env.GMAIL_USER!.trim();
  const port = Number(process.env.SMTP_PORT) || 465;
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port,
    secure: port === 465,
    auth: { user, pass: process.env.GMAIL_APP_PASSWORD!.replace(/\s/g, '') }, // גוגל מציגה את הסיסמה עם רווחים
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
  await transport.sendMail({ from: { name: 'שופטי השחייה בישראל', address: user }, ...m });
}
