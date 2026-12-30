'use client';

import { useState, useTransition } from 'react';
import SignatureCanvas from './SignatureCanvas';
import { signReport } from '@/actions/signature';

// חתימה על דוח השופט/ת הראשי/ת
export default function SignaturePad({ competitionId, sessionId, submit, name }: { competitionId: string; sessionId: string; submit: string; name: string }) {
  const [image, setImage] = useState('');
  const [err, setErr] = useState('');
  const [pending, start] = useTransition();
  return (
    <div>
      <SignatureCanvas
        label={`חתימה של ${name}`}
        disabled={pending}
        onChange={(i) => {
          setImage(i);
          setErr('');
        }}
      />
      {err && <div className="msg err" role="alert">{err}</div>}
      <button
        type="button"
        className="jud-btn-primary"
        style={{ marginTop: 10 }}
        disabled={!image || pending}
        onClick={() =>
          start(async () => {
            const r = await signReport({ competitionId, sessionId, image });
            if (!r.ok) setErr(r.message);
          })
        }
      >
        {pending ? '...' : submit}
      </button>
    </div>
  );
}
