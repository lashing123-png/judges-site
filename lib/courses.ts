import type { Competition, User } from '@prisma/client';
import { iso } from './utils';

// קורסי שופטים: מי שמעביר/ה קורס רושם/ת את המפגשים שלו/ה, ואדמין מאשר/ת. רק מפגש מאושר שאינו בזום נכנס לדוח החזר הנסיעות
export const canTeach = (u: Pick<User, 'isAdmin' | 'isInstructor'>) => u.isAdmin || u.isInstructor;

// בדוח הנסיעות קורס מופיע לצד התחרויות, עם מזהה משלו
const PREFIX = 'course-';
export const courseRef = (id: string) => PREFIX + id;
export const courseIds = (refs: string[]) => refs.filter((r) => r.startsWith(PREFIX)).map((r) => r.slice(PREFIX.length));
export const courseLabel = (name: string) => (/^קורס(\s|$)/.test(name) ? name : `קורס: ${name}`);
export const reimbursed = { approvedAt: { not: null }, online: false } as const;

// מפגש כ"תחרות" של יום אחד, כדי שיחושב באותם כללים: הלוך וחזור לכל יום, ולינה מבטלת את הדרך הביתה באותו לילה
export function meetingEntry(name: string, m: { courseId: string; date: Date; lodging: boolean }) {
  const day = iso(m.date);
  const comp: Pick<Competition, 'id' | 'name' | 'date' | 'endDate' | 'sessions'> = {
    id: courseRef(m.courseId),
    name: courseLabel(name),
    date: m.date,
    endDate: null,
    sessions: [{ id: `isr-${day.replace(/-/g, '')}`, label: 'מפגש קורס' }],
  };
  return { comp, reg: { sessions: [] as string[], lodging: m.lodging, lodgingNights: m.lodging ? [day] : [] } };
}
