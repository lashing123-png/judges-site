import { prisma } from '@/lib/prisma';
import { requireAdminPage } from '@/lib/authz';
import ActivityManager from '@/components/ActivityManager';
import { activitiesOf, activityKey, type Activity } from '@/lib/activities';
import { fullName, sortByName } from '@/lib/utils';

export default async function AdminActivities() {
  await requireAdminPage();
  const users = sortByName(
    await prisma.user.findMany({
      where: { status: { not: 'PENDING' } },
      select: { id: true, firstName: true, lastName: true, club: true, status: true, courses: true, internationalComps: true },
    }),
  );
  const map = new Map<string, Activity & { key: string; judges: { id: string; name: string }[] }>();
  for (const u of users) {
    for (const a of activitiesOf(u)) {
      const key = activityKey(a);
      const row = map.get(key) ?? { ...a, key, judges: [] };
      if (!row.judges.some((j) => j.id === u.id)) row.judges.push({ id: u.id, name: fullName(u) });
      map.set(key, row);
    }
  }
  const activities = [...map.values()].sort((a, b) => b.year.localeCompare(a.year) || a.name.localeCompare(b.name, 'he'));
  return <ActivityManager activities={activities} judges={users.filter((u) => u.status === 'ACTIVE').map((u) => ({ id: u.id, name: fullName(u), club: u.club }))} />;
}
