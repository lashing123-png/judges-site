import { REPORT_ROLES, ROLE_OPTIONS } from './constants';

// סינון דוחות לפי תפקיד: אפשר לבחור כמה תפקידים, ומוצג מי ששימש/ה לפחות באחד מהם
const HEAD = 'שופט/ת ראשי/ת';
const STARTER = 'מזניק/ה';
const BOTH = 'שופט/ת ראשי/ת ומזניק/ה';
export const UNASSIGNED = 'טרם שובץ';

type Param = string | string[] | null | undefined;
export const pickRoles = (p: Param, options: string[]) => {
  const want = Array.isArray(p) ? p : [p];
  return options.filter((r) => want.includes(r));
};
// התפקיד המשולב נכלל גם בבחירה של שופט/ת ראשי/ת וגם בבחירה של מזניק/ה
export const roleMatches = (picked: string[], role: string) =>
  picked.includes(role) || (role === BOTH && (picked.includes(HEAD) || picked.includes(STARTER)));
// העמודות של הדוח הכללי: בלי סינון, כל התפקידים
export const roleColumns = (picked: string[]) => (picked.length ? REPORT_ROLES.filter((r) => roleMatches(picked, r)) : REPORT_ROLES);

// התפקידים של כל שופט/ת בתחרות אחת, והאפשרויות לסינון לפי מה ששובץ בה בפועל
export function competitionRoles(assignments: { judgeId: string | null; role: string }[]) {
  const byJudge = new Map<string, string[]>();
  const used = new Set<string>();
  for (const a of assignments) {
    if (!a.judgeId) continue;
    const list = byJudge.get(a.judgeId) ?? [];
    if (!list.includes(a.role)) byJudge.set(a.judgeId, [...list, a.role]);
    used.add(a.role);
    if (a.role === BOTH) used.add(HEAD).add(STARTER);
  }
  const options = [...ROLE_OPTIONS.filter((r) => used.has(r)), ...[...used].filter((r) => !ROLE_OPTIONS.includes(r)).sort((a, b) => a.localeCompare(b, 'he'))];
  return {
    options: options.length ? [...options, UNASSIGNED] : [],
    rolesOf: (judgeId: string) => byJudge.get(judgeId) ?? [],
    matches: (judgeId: string, picked: string[]) => {
      const own = byJudge.get(judgeId) ?? [];
      return !picked.length || (own.length ? own.some((r) => roleMatches(picked, r)) : picked.includes(UNASSIGNED));
    },
  };
}
