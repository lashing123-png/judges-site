import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/authz';
import { feedbackWhere } from '@/lib/feedback';
import { SCALE, sectionsFor } from '@/lib/feedbackForm';
import { at, CHECKS, LINES, lineSize, markAt, MARK_ROWS, NOTES, noteSize, pt } from '@/lib/feedbackSheet';
import { deleteFeedback } from '@/actions/feedback';
import DateText, { fmtDate } from '@/components/DateText';
import FeedbackSheet from '@/components/FeedbackSheet';
import Form from '@/components/Form';
import PrintButton from '@/components/PrintButton';

const png = (b: Uint8Array) => `data:image/png;base64,${Buffer.from(b).toString('base64')}`;

export default async function FeedbackPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const [{ id }, { saved }, me] = await Promise.all([props.params, props.searchParams, requireUser()]);
  const f = await prisma.traineeFeedback.findFirst({ where: { AND: [{ id }, feedbackWhere(me)] } });
  if (!f) notFound();
  const ratings = f.ratings as Record<string, number>;
  const items = sectionsFor(f.role).flatMap((s) => s.items);

  const line = (k: keyof typeof LINES, text: string) => <div className="fbo-in" style={{ ...at(LINES[k]), fontSize: pt(lineSize(text, LINES[k])) }}>{text}</div>;
  const marks = (page: 1 | 2) =>
    items.filter((i) => MARK_ROWS[i.key].page === page).map((i) => {
      const col = SCALE.findIndex((s) => s.value === ratings[i.key]);
      return col < 0 ? null : <div key={i.key} className="fbo-mark on" style={markAt(i.key, col, 11.5)} role="img" aria-label={`${i.title}: ${SCALE[col].label}`}><span>{SCALE[col].short}</span></div>;
    });
  const sign = (k: 'mentorSign' | 'traineeSign', b: Uint8Array | null, label: string) =>
    // eslint-disable-next-line @next/next/no-img-element
    b && <div className="fbo-in fbo-sign" style={at(LINES[k])}><img src={png(b)} alt={label} /></div>;

  return (
    <div className="stack">
      {/* שולי ההדפסה כבר נמצאים בטופס עצמו */}
      <style>{'@page{size:A4;margin:0}'}</style>
      <div className="no-print stack" style={{ gap: 10 }}>
        {saved && <div className="msg ok" role="status">המשוב נשמר.</div>}
        <div className="row">
          <PrintButton label="הדפסה או שמירה כ-PDF" />
          <Link href="/feedback" className="jud-btn-ghost" style={{ textDecoration: 'none' }}>לכל המשובים</Link>
          <Form action={deleteFeedback} submit="מחיקה" submitClass="jud-btn-ghost danger" confirm={`למחוק את המשוב על ${f.traineeName}? אי אפשר לשחזר אותו.`} inline><input type="hidden" name="id" value={f.id} /></Form>
        </div>
        <div className="small muted">מולא על ידי {f.authorName}, <DateText date={f.createdAt} /></div>
      </div>

      <FeedbackSheet page={1}>
        {line('trainee', f.traineeName)}
        {line('mentor', f.mentorName)}
        {line('competition', f.competition)}
        {line('location', f.location)}
        {line('date', fmtDate(f.date))}
        {line('role', f.role)}
        {line('sessionNo', String(f.sessionNo))}
        {marks(1)}
        {(['strengths', 'improve', 'notes'] as const).map((k) => (
          <div key={k} className="fbo-in fbo-note" style={{ ...at(NOTES[k]), fontSize: pt(noteSize(f[k]) ?? 6) }}>{f[k]}</div>
        ))}
        <div className="fbo-check on" style={at(CHECKS[f.ready ? 'ready' : 'more'])}><span>✓</span></div>
        {line('moreAt', f.moreAt)}
        {sign('mentorSign', f.mentorSign, 'חתימת החונך/ת')}
        {sign('traineeSign', f.traineeSign, 'חתימת החניך/ה')}
      </FeedbackSheet>
      <FeedbackSheet page={2}>
        {line('trainee2', f.traineeName)}
        {line('date2', fmtDate(f.date))}
        {marks(2)}
      </FeedbackSheet>
    </div>
  );
}
