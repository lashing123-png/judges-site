// תפקידי שופט/ת ראשי/ת במפת הבריכה
export const HEAD_ROLES = ['שופט/ת ראשי/ת', 'שופט/ת ראשי/ת ומזניק/ה'];

// תפקידי חניכה: עמדות נפרדות בצבע אחר. נספרים בנפרד, ולא מקנים מעמד של שופט/ת ראשי/ת (למשל בהחזר נסיעות בליגה)
export const HEAD_TRAINEE = 'שופט/ת ראשי/ת בחניכה';
export const STARTER_TRAINEE = 'מזניק/ה בחניכה';
export const STROKE_TRAINEE = 'סגנון בחניכה';
export const PLACING_TRAINEE = 'הצבות בחניכה';
const TRAINEE_ROLES = [HEAD_TRAINEE, STARTER_TRAINEE, STROKE_TRAINEE, PLACING_TRAINEE];
export const isTraineeRole = (role: string) => TRAINEE_ROLES.includes(role);

export const TIMER_ROLE = 'מודד/ת זמנים';

export const ROLE_OPTIONS = [
  'שופט/ת ראשי/ת',
  'מזניק/ה',
  'שופט/ת ראשי/ת ומזניק/ה',
  HEAD_TRAINEE,
  STARTER_TRAINEE,
  'סגנון',
  STROKE_TRAINEE,
  'הצבות',
  PLACING_TRAINEE,
  TIMER_ROLE,
  'פניות',
  'שופט זמן ראשי ודירוג',
  'שופט/ת פניות ראשי',
  'רזרבה',
];

// תפקידים/הסמכות שאפשר לסמן בכרטיס השופט/ת ("ניסיון בתפקידים"). בחירה מרשימה, לא הקלדה חופשית.
export const EXPERIENCE_ROLES = [
  'מודד זמן',
  'שופט פניות',
  'שופט סגנון',
  'מציב',
  'שופט ראשי ליגה',
  'שופט ראשי מחוזי',
  'שופט ראשי ארצי',
  'שופט ראשי בינ"ל',
  'מזניק מחוזי',
  'מזניק ארצי',
  'מזניק בינ"ל',
  'שופט בחניכה', // לא הסמכה לתפקיד רגיל ולא הרשאה: רק המלצה לעמדות החניכה במפה
];

// "בהכשרה ל...": סימון של אדמין בכרטיס, נשמר יחד עם ניסיון בתפקידים. מידע לשופט/ת הראשי/ת והמלצה לעמדת החניכה
// המתאימה, בלי הסמכה לתפקיד ובלי הרשאה
const TRAINEE = 'שופט בחניכה';
export const TRAINING_ROLES = [
  { id: 'בהכשרה: שופט ראשי', label: 'שופט/ת ראשי/ת', role: HEAD_TRAINEE },
  { id: 'בהכשרה: מזניק', label: 'מזניק/ה', role: STARTER_TRAINEE },
  { id: 'בהכשרה: שופט סגנון', label: 'שופט/ת סגנון', role: STROKE_TRAINEE },
  { id: 'בהכשרה: מציב', label: 'מציב/ה', role: PLACING_TRAINEE },
];
// הטקסט שמוצג ליד השם, או ריק למי שלא בהכשרה
export const trainingLabel = (certs: string[]) => {
  const list = TRAINING_ROLES.filter((t) => certs.includes(t.id)).map((t) => t.label);
  return list.length ? `בהכשרה: ${list.join(', ')}` : certs.includes(TRAINEE) ? 'בחניכה' : '';
};
const CARD_ROLES = [...EXPERIENCE_ROLES, ...TRAINING_ROLES.map((t) => t.id)];
export const isCardRole = (r: string) => CARD_ROLES.includes(r);

// תפקידים בגיליון ההיסטוריה -> תפקידי האתר
const HISTORY_ROLE_MAP: Record<string, string> = {
  'מודד זמנים': 'מודד/ת זמנים',
  'מודד זמן': 'מודד/ת זמנים',
  'פניות': 'פניות',
  'שופט פניות': 'פניות',
  'סגנון': 'סגנון',
  'שופט סגנון': 'סגנון',
  'מציב': 'הצבות',
  'הצבות': 'הצבות',
  'שופט ראשי': 'שופט/ת ראשי/ת',
  'מזניק': 'מזניק/ה',
  'שופט ראשי ומזניק': 'שופט/ת ראשי/ת ומזניק/ה',
  'שופט פניות ראשי': 'שופט/ת פניות ראשי',
  'שופט זמן ראשי ודירוג': 'שופט זמן ראשי ודירוג',
  'רזרבה': 'רזרבה',
  'מתלמד שופט ראשי': HEAD_TRAINEE,
  'מתלמד מזניק': STARTER_TRAINEE,
};
export const normalizeRole = (s: string) => {
  const t = s.trim();
  return ROLE_OPTIONS.includes(t) ? t : HISTORY_ROLE_MAP[t] ?? t;
};

// אילו הסמכות (מכרטיס השופט/ת) מתאימות לכל תפקיד בעמדה. לתפקיד משולב צריך הסמכה מכל קבוצה.
export const HEAD_CERTS = ['שופט ראשי ליגה', 'שופט ראשי מחוזי', 'שופט ראשי ארצי', 'שופט ראשי בינ"ל'];
export const STARTER_CERTS = ['מזניק מחוזי', 'מזניק ארצי', 'מזניק בינ"ל'];
const ROLE_CERTS: Record<string, string[][]> = {
  'שופט/ת ראשי/ת': [HEAD_CERTS],
  'מזניק/ה': [STARTER_CERTS],
  'שופט/ת ראשי/ת ומזניק/ה': [HEAD_CERTS, STARTER_CERTS],
  'סגנון': [['שופט סגנון']],
  'הצבות': [['מציב']],
  'מודד/ת זמנים': [['מודד זמן']],
  'פניות': [['שופט פניות']],
  'שופט/ת פניות ראשי': [['שופט פניות']],
  'שופט זמן ראשי ודירוג': [['מודד זמן']],
  ...Object.fromEntries(TRAINING_ROLES.map((t) => [t.role, [[TRAINEE, t.id]]])),
};
export const isCertifiedFor = (role: string, certs: string[]) => {
  const groups = ROLE_CERTS[role];
  return !!groups?.length && groups.every((g) => g.some((c) => certs.includes(c)));
};

// נשמר בעמודת roleExperience כטקסט, תפקיד בכל שורה.
export const parseExperienceRoles = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
// פרופיל הרשאה "שופט/ת ראשי/ת": מי שמסומן/ת בכרטיס כשופט ראשי בדרג כלשהו (ליגה, מחוזי, ארצי, בינ"ל)
export const hasHeadProfile = (roleExperience: string) => parseExperienceRoles(roleExperience).some((r) => HEAD_CERTS.includes(r));
export const serializeExperienceRoles = (roles: string[]) =>
  CARD_ROLES.filter((r) => roles.includes(r)).join('\n');

// כל שופט/ת חדש/ה (הרשמה, יצירה ע"י מנהל/ת או ייבוא מקובץ) מתחיל/ה עם שני התפקידים האלה
export const DEFAULT_EXPERIENCE = serializeExperienceRoles(['מודד זמן', 'שופט פניות']);

// עמדה במפה שמאיישים בלי שופט/ת: בלי שם, ולא נספרת לאף אחד/ת
export const VOLUNTEER_LABEL = 'מתנדב מהקהל';
export const volunteerName = (club: string) => (club ? `${VOLUNTEER_LABEL} (${club})` : VOLUNTEER_LABEL);
export const VOLUNTEER_ID = 'volunteer'; // ערך הבחירה שלו בטופס, במקום מזהה שופט/ת

// תפקיד שאין לו עמדה במפה (כרוז, מזכירות...): נשמר כשיבוץ רגיל, עם מזהה עמדה שמתחיל ב-x~
const OFF_MAP = 'x~';
export const newOffMapId = () => OFF_MAP + crypto.randomUUID();
export const isOffMap = (positionId: string) => positionId.startsWith(OFF_MAP);
// בדוח הכללי כל התפקידים שלא ברשימה נספרים יחד בעמודה אחת
export const OTHER_ROLE = 'תפקיד אחר';
export const REPORT_ROLES = [...ROLE_OPTIONS, OTHER_ROLE];
