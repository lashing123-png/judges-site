import type { Prisma, User } from '@prisma/client';
import { managedCompetitionIds, managesAll } from './authz';

// מי ממלא/ת משוב חניכה: שופטים ראשיים (לפי הכרטיס או בשיבוץ לתחרות) ואדמינים
export const canGiveFeedback = async (user: User) => managesAll(user) || (await managedCompetitionIds(user)).length > 0;

// משוב הוא הערכה אישית: רואים אותו רק מי שמילא/ה אותו ואדמינים
export const feedbackWhere = (user: User): Prisma.TraineeFeedbackWhereInput => (user.isAdmin ? {} : { authorId: user.id });
