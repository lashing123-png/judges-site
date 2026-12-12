'use client';

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from 'react';
import type { ActionResult } from '@/lib/action';

const initial: ActionResult = { ok: false, message: '' };

function Submit({ label, className, pending }: { label: string; className?: string; pending: boolean }) {
  return (
    <button type="submit" className={className ?? 'jud-btn-primary'} disabled={pending}>
      {pending ? '...' : label}
    </button>
  );
}

type Props = {
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
  children?: ReactNode;
  submit?: string;
  submitClass?: string;
  confirm?: string;
  resetOnOk?: boolean;
  className?: string;
  inline?: boolean;
};

// עוטף Server Action: מציג הודעת הצלחה/שגיאה, מאפשר אישור לפני שליחה ואיפוס טופס
export default function Form({ action, children, submit, submitClass, confirm, resetOnOk, className, inline }: Props) {
  const [state, formAction, pending] = useActionState(action, initial);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && resetOnOk) ref.current?.reset();
  }, [state, resetOnOk]);
  return (
    <form
      ref={ref}
      action={formAction}
      className={`${inline ? 'inline-form' : ''} ${className ?? ''}`}
      onSubmit={(e) => {
        // שולחים בעצמנו: כש-React מריץ את ה-action הוא מאפס את הטופס אחרי כל שליחה (גם בשגיאה),
        // ותיבות סימון חוזרות למצב ההתחלתי בלי שהמשתמש/ת שם/ה לב. איפוס רק לפי resetOnOk
        e.preventDefault();
        if (pending || (confirm && !window.confirm(confirm))) return;
        const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => formAction(fd));
      }}
    >
      {children}
      {submit && <Submit label={submit} className={submitClass} pending={pending} />}
      {state.message && (
        <div className={`msg ${state.ok ? 'ok' : 'err'}`} role="status">
          {state.message}
        </div>
      )}
    </form>
  );
}
