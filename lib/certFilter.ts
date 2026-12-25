import { EXPERIENCE_ROLES, HEAD_CERTS, parseExperienceRoles, STARTER_CERTS, TRAINING_ROLES } from './constants';

// סינון דוחות לפי ההסמכה שמסומנת בכרטיס השופט/ת. אפשר לבחור כמה, ומוצג מי שיש לו/ה לפחות אחת מהן
const GROUPS: Record<string, string[]> = {
  'שופט ראשי (כל הדרגים)': HEAD_CERTS,
  'מזניק (כל הדרגים)': STARTER_CERTS,
};
export const CERT_OPTIONS = [...Object.keys(GROUPS), ...EXPERIENCE_ROLES, ...TRAINING_ROLES.map((t) => t.id)];

export const pickCerts = (p: string | string[] | undefined) => {
  const want = Array.isArray(p) ? p : [p];
  return CERT_OPTIONS.filter((c) => want.includes(c));
};
export const matchesCerts = (roleExperience: string, picked: string[]) => {
  const own = parseExperienceRoles(roleExperience);
  return !picked.length || picked.some((c) => (GROUPS[c] ?? [c]).some((x) => own.includes(x)));
};
export const certsLabel = (roleExperience: string) => parseExperienceRoles(roleExperience).join(', ');
