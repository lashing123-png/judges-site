import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/authz';
import { canTeach } from '@/lib/courses';
import { fullName, sortByName } from '@/lib/utils';
import { approveMeetings, deleteMeeting, updateCourse } from '@/actions/courses';
import CourseForm from '@/components/CourseForm';
import DateText from '@/components/DateText';
import Form from '@/components/Form';

export default async function CoursesPage() {
  const me = await requireUser();
  if (!canTeach(me)) redirect('/profile');
  // מי שאינו/ה אדמין רואה רק את המפגשים שלו/ה. שמות הקורסים משותפים, כי אפשר להעביר קורס ביחד
  const [courses, instructors] = await Promise.all([
    prisma.course.findMany({
      orderBy: { createdAt: 'desc' },
      include: { meetings: { where: me.isAdmin ? {} : { judgeId: me.id }, orderBy: { date: 'asc' }, include: { judge: true } } },
    }),
    me.isAdmin ? prisma.user.findMany({ where: { isInstructor: true, status: 'ACTIVE' } }).then(sortByName) : null,
  ]);
  const shown = courses.filter((c) => c.meetings.length);
  // בקשות לאישור: קורס + מי שהעביר/ה, עם כל המפגשים שלו/ה ביחד
  const groups = new Map<string, { course: (typeof courses)[number]; list: (typeof courses)[number]['meetings'] }>();
  if (me.isAdmin)
    for (const c of courses)
      for (const m of c.meetings.filter((x) => !x.approvedAt)) {
        const k = `${c.id}|${m.judgeId}`;
        groups.set(k, { course: c, list: [...(groups.get(k)?.list ?? []), m] });
      }

  return (
    <div className="stack">
      {groups.size > 0 && (
        <div className="card">
          <h2 className="jud-heading h2" style={{ marginBottom: 10 }}>ממתינים לאישור</h2>
          <div className="stack" style={{ gap: 10 }}>
            {[...groups].map(([k, g]) => (
              <div key={k} className="note-item">
                <strong>{fullName(g.list[0].judge)} · {g.course.name}</strong>
                <div className="small muted">{g.course.location || 'בלי כתובת'}</div>
                <div className="row small" style={{ margin: '8px 0' }}>
                  {g.list.map((m) => (<span key={m.id}><DateText date={m.date} />{m.online ? ' (בזום, בלי החזר)' : m.lodging ? ' (עם לינה)' : ''}</span>))}
                </div>
                <Form action={approveMeetings} submit={g.list.length === 1 ? 'אישור המפגש' : `אישור ${g.list.length} המפגשים`} inline>
                  {g.list.map((m) => (<input key={m.id} type="hidden" name="meetingId" value={m.id} />))}
                </Form>
              </div>
            ))}
          </div>
          <p className="small muted" style={{ marginTop: 10 }}>מפגש שלא מאשרים אפשר למחוק ברשימה שלמטה.</p>
        </div>
      )}

      <div className="card">
        <h2 className="jud-heading h2" style={{ marginBottom: 6 }}>רישום מפגשי קורס</h2>
        <p className="small muted" style={{ marginBottom: 14 }}>
          לכל יום שבו הועבר קורס רושמים מפגש אחד, גם אם היו בו כמה שיעורים. ההחזר הוא הלוך וחזור מכתובת המגורים שבכרטיס. {me.isAdmin ? 'מפגש שאדמין רושם/ת מאושר מיד.' : 'המפגשים נכנסים לדוח החזר הנסיעות אחרי אישור של אדמין.'}
        </p>
        {instructors && !instructors.length ? (
          <div className="notice info">עוד לא סומנו מעבירי קורסים. מסמנים בכרטיס השופט/ת: &quot;מעביר/ה קורסי שופטים&quot;.</div>
        ) : (
          <CourseForm courses={courses.map((c) => ({ id: c.id, name: c.name, location: c.location }))} instructors={instructors?.map((j) => ({ id: j.id, name: fullName(j) }))} />
        )}
        {!me.isAdmin && !me.address.trim() && <div className="notice info" style={{ marginTop: 12 }}>חסרה כתובת מגורים בכרטיס שלך, ובלעדיה אי אפשר לחשב החזר.</div>}
      </div>

      <div className="card">
        <h2 className="jud-heading h2" style={{ marginBottom: 10 }}>{me.isAdmin ? 'כל הקורסים' : 'הקורסים שלי'}</h2>
        {!shown.length && <div className="muted small">עוד לא נרשמו מפגשים.</div>}
        <div className="stack">
          {shown.map((c) => (
            <section key={c.id}>
              <h3 className="jud-heading h3">{c.name}</h3>
              <div className="small muted" style={{ marginBottom: 8 }}>{c.location || 'בלי כתובת'}</div>
              <div className="tblwrap">
                <table className="jud-table cards">
                  <thead><tr><th>תאריך</th>{me.isAdmin && <th>מי העביר/ה</th>}<th>סוג</th><th>סטטוס</th><th></th></tr></thead>
                  <tbody>
                    {c.meetings.map((m) => (
                      <tr key={m.id}>
                        <td><DateText date={m.date} /></td>
                        {me.isAdmin && <td>{fullName(m.judge)}</td>}
                        <td>{m.online ? 'בזום, בלי החזר' : m.lodging ? 'פרונטלי, עם לינה' : 'פרונטלי'}</td>
                        <td><span className={`jud-chip ${m.approvedAt ? 'chip-ok' : 'chip-accent'}`}>{m.approvedAt ? 'מאושר' : 'ממתין לאישור'}</span></td>
                        <td>
                          {(me.isAdmin || !m.approvedAt) && (
                            <Form action={deleteMeeting} submit="מחיקה" submitClass="jud-btn-ghost sm danger" confirm="למחוק את המפגש?" inline><input type="hidden" name="meetingId" value={m.id} /></Form>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {me.isAdmin && (
                <details style={{ marginTop: 8 }}>
                  <summary className="small">עריכת שם וכתובת</summary>
                  <Form action={updateCourse} submit="שמירה" className="stack">
                    <input type="hidden" name="courseId" value={c.id} />
                    <div className="grid2" style={{ marginTop: 8 }}>
                      <div><label className="lbl" htmlFor={`n-${c.id}`}>שם הקורס</label><input id={`n-${c.id}`} className="jud-input" name="name" defaultValue={c.name} maxLength={200} required /></div>
                      <div><label className="lbl" htmlFor={`l-${c.id}`}>כתובת הקורס</label><input id={`l-${c.id}`} className="jud-input" name="location" defaultValue={c.location} maxLength={200} /></div>
                    </div>
                  </Form>
                </details>
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
