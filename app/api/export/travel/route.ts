import * as XLSX from 'xlsx';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/authz';
import { fullName, sortByJudgeName } from '@/lib/utils';
import { courseIds, courseRef, meetingEntry, reimbursed } from '@/lib/courses';
import { travelDays } from '@/lib/travel';
import { directionsLink, distanceReady, distancesTo, type Distance } from '@/lib/googleDistance';
import { estimateKm } from '@/lib/estimate';
import { HEAD_ROLES } from '@/lib/constants';
import { travelWorkbook, type LeagueSkip, type TravelLeg } from '@/lib/travelReport';


export const maxDuration = 300;

type Entry = Parameters<typeof travelDays>[0][number];

const isDay = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));

// דוח החזרי נסיעה לטווח תאריכים: ?from=&to=&c=<תחרות>&venue_<תחרות>=<כתובת הבריכה>&judge=<שופט/ת, לא חובה>
// עם judge הקובץ מיועד לשליחה, ולכן כל הגיליונות בו כוללים רק את אותו/ה שופט/ת
// כולל כתובות מגורים, ולכן אדמינים בלבד
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response('Unauthorized', { status: 401 });
  if (!user.isAdmin) return new Response('Forbidden', { status: 403 });

  const q = new URL(req.url).searchParams;
  const from = q.get('from');
  const to = q.get('to');
  const ids = q.getAll('c');
  const judgeId = q.get('judge') || null;
  if (!isDay(from) || !isDay(to) || from > to || !ids.length) return new Response('יש לבחור תאריכים ותחרות או קורס אחד לפחות', { status: 400 });

  // מי שסומן/ה "לא הגיע/ה" לא מקבל/ת החזר
  const all = sortByJudgeName(
    await prisma.registration.findMany({ where: { competitionId: { in: ids }, noShow: false, ...(judgeId && { judgeId }) }, include: { judge: true, competition: true } }),
  );

  // תחרות ליגה: החזר רק למי שהוגדר/ה שופט/ת ראשי/ת בה, בשיבוץ האדמין או בתפקיד שופט/ת ראשי/ת במפת הבריכה
  const league = [...new Set(all.filter((r) => r.competition.isLeague).map((r) => r.competitionId))];
  const [heads, placed] = league.length
    ? await Promise.all([
        prisma.competitionHeadJudge.findMany({ where: { competitionId: { in: league } }, select: { competitionId: true, judgeId: true } }),
        prisma.assignment.findMany({ where: { competitionId: { in: league }, role: { in: HEAD_ROLES }, judgeId: { not: null } }, select: { competitionId: true, judgeId: true } }),
      ])
    : [[], []];
  const isHead = new Set([...heads, ...placed].map((h) => `${h.competitionId}|${h.judgeId}`));
  const skipped: LeagueSkip[] = [];
  const regs = all.filter((r) => {
    if (!r.competition.isLeague || isHead.has(`${r.competitionId}|${r.judgeId}`)) return true;
    const days = travelDays([{ comp: r.competition, reg: r }]).days.map((d) => d.day).filter((d) => d >= from && d <= to);
    if (days.length) skipped.push({ name: fullName(r.judge), email: r.judge.email, competition: r.competition.name, days });
    return false;
  });

  // קיבוץ לפי שופט/ת ובריכה. הזכאות מחושבת על כל ימי ההשתתפות, ורק אחר כך נחתכת לטווח,
  // כדי ששני דוחות עוקבים לא יכפילו או יפספסו נסיעה
  const taught = courseIds(ids);
  const meetings = taught.length
    ? await prisma.courseMeeting.findMany({ where: { courseId: { in: taught }, ...reimbursed, ...(judgeId && { judgeId }) }, include: { judge: true, course: true }, orderBy: { date: 'asc' } })
    : [];
  // תחרויות וקורסים ביחד: שניהם באותו מקום ובאותו יום הם נסיעה אחת
  const entries = sortByJudgeName([
    ...regs.map((r) => ({ judge: r.judge, ref: r.competitionId, location: r.competition.location, entry: { comp: r.competition, reg: r } as Entry })),
    ...meetings.map((m) => ({ judge: m.judge, ref: courseRef(m.courseId), location: m.course.location, entry: meetingEntry(m.course.name, m) as Entry })),
  ]);
  const groups = new Map<string, { venue: string; regs: typeof entries }>();
  for (const r of entries) {
    const venue = (q.get(`venue_${r.ref}`) ?? r.location).trim().replace(/\s+/g, ' ').slice(0, 200);
    const key = `${r.judge.id}|${venue || r.ref}`;
    const g = groups.get(key) ?? { venue, regs: [] };
    g.regs.push(r);
    groups.set(key, g);
  }
  const legs = [...groups.values()]
    .map((g) => {
      const t = travelDays(g.regs.map((r) => r.entry));
      return { ...g, judge: g.regs[0].judge, notes: t.notes, days: t.days.filter((d) => d.day >= from && d.day <= to) };
    })
    .filter((g) => g.days.length);
  if (judgeId && !legs.length)
    return new Response(skipped.length ? 'אין החזר לשופט/ת בבחירה הזאת: בתחרות ליגה ההחזר הוא רק לשופט/ת ראשי/ת.' : 'אין לשופט/ת ימי השתתפות בתאריכים ובתחרויות שנבחרו.', { status: 404 });

  const byVenue = new Map<string, Map<string, Distance>>();
  for (const venue of new Set(legs.map((l) => l.venue)))
    byVenue.set(venue, await distancesTo(venue, legs.filter((l) => l.venue === venue).map((l) => l.judge.address.trim())));

  const rows = legs.map((l): TravelLeg => {
    const address = l.judge.address.trim();
    const d = byVenue.get(l.venue)?.get(address);
    const notes = [...l.notes];
    if (!address) notes.push('חסרה כתובת בכרטיס השופט/ת');
    else if (!/\d/.test(address)) notes.push('בכתובת אין מספר בית');
    if (!l.venue) notes.push('חסרה כתובת הבריכה');
    if (d?.note) notes.push(d.note);
    // בלי Google Maps, או כשהוא לא החזיר מרחק: הערכה לפי היישובים
    const est = d?.km == null && address && l.venue ? estimateKm(address, l.venue) : null;
    if (est?.note) notes.push(est.note);
    const elsewhere = legs.some((o) => o !== l && o.judge.id === l.judge.id && o.days.some((x) => l.days.some((y) => y.day === x.day)));
    if (elsewhere) notes.push('באותו יום גם תחרות או קורס במקום אחר: כדאי לבדוק את הנסיעות');
    return {
      name: fullName(l.judge),
      email: l.judge.email,
      phone: l.judge.phone,
      address,
      venue: l.venue,
      days: l.days,
      km: d?.km ?? est?.km ?? null,
      source: d?.km != null ? 'Google Maps' : 'משוער',
      link: address && l.venue ? directionsLink(address, l.venue) : '',
      notes,
    };
  });

  const who = judgeId ? `${rows[0].name.replace(/[\\/:*?"<>|]/g, '-').trim().replace(/\s+/g, '_')}_` : '';
  const buf = XLSX.write(travelWorkbook(rows, skipped), { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`החזרי_נסיעה_${who}${from}_עד_${to}.xlsx`)}`,
      'Cache-Control': 'no-store',
    },
  });
}
