'use client';

import { useId, useState } from 'react';
import { CLUBS } from '@/lib/clubs';
import { VOLUNTEER_ID, VOLUNTEER_LABEL } from '@/lib/constants';
import JudgeSelect, { type JudgeOption } from './JudgeSelect';

// האגודה של המתנדב מהקהל. לא חובה
export default function ClubSelect({ name, value, onChange }: { name?: string; value?: string; onChange?: (club: string) => void }) {
  const id = useId();
  return (
    <div>
      <label className="lbl" htmlFor={id}>אגודה של המתנדב (לא חובה)</label>
      <select id={id} className="jud-input" name={name} value={value} onChange={(e) => onChange?.(e.target.value)}>
        <option value="">— ללא אגודה —</option>
        {CLUBS.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
    </div>
  );
}

// בחירת שופט/ת או מתנדב מהקהל בטופס. בחירה במתנדב פותחת את רשימת האגודות
export function PersonField({ judges }: { judges: JudgeOption[] }) {
  const [picked, setPicked] = useState('');
  return (
    <div className="stack" style={{ gap: 6 }}>
      <JudgeSelect name="judgeId" required judges={[...judges, { id: VOLUNTEER_ID, name: VOLUNTEER_LABEL }]} onChange={setPicked} />
      {picked === VOLUNTEER_ID && <ClubSelect name="volunteerClub" />}
    </div>
  );
}
