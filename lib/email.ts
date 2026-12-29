// כרטיס שופט/ת בלי מייל: העמודה במסד הנתונים חובה וייחודית, ולכן נשמרת בה כתובת פנימית (הסיומת invalid. שמורה ואף פעם לא קיימת).
// הכתובת הזו לא מוצגת באתר ולא נשלח אליה מייל. אי אפשר להתחבר עד שמזינים בכרטיס מייל אמיתי ומאפסים סיסמה.
const NO_MAIL = '@no-mail.invalid';
export const noMailAddress = () => `${crypto.randomUUID()}${NO_MAIL}`;
export const hasMail = (email: string) => !email.endsWith(NO_MAIL);
// לתצוגה ולדוחות: ריק למי שאין לו/ה מייל
export const showMail = (email: string) => (hasMail(email) ? email : '');
