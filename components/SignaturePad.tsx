'use client';

import { useEffect, useRef, useState, useTransition, type PointerEvent } from 'react';
import { signReport } from '@/actions/signature';

const W = 900;
const H = 300;

// חלון חתימה באצבע, בעט או בעכבר. הקנבס בגודל קבוע, כך שסיבוב הטלפון לא מוחק את החתימה
export default function SignaturePad({ competitionId, sessionId, submit, name }: { competitionId: string; sessionId: string; submit: string; name: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [length, setLength] = useState(0); // אורך הקו שצויר, כדי לא לקבל חתימה ריקה או נקודה
  const [err, setErr] = useState('');
  const [pending, start] = useTransition();
  const drawn = length > 80;

  function clear() {
    const c = ref.current!.getContext('2d')!;
    c.fillStyle = '#fff';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = '#122629';
    c.lineWidth = 4;
    c.lineCap = c.lineJoin = 'round';
    last.current = null;
    setLength(0);
    setErr('');
  }
  useEffect(clear, []);

  const at = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height };
  };
  function down(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0 || pending) return;
    ref.current!.setPointerCapture(e.pointerId);
    last.current = at(e);
  }
  function move(e: PointerEvent) {
    const from = last.current;
    if (!from || !e.isPrimary) return;
    const to = at(e);
    const c = ref.current!.getContext('2d')!;
    c.beginPath();
    c.moveTo(from.x, from.y);
    c.lineTo(to.x, to.y);
    c.stroke();
    last.current = to;
    setLength((n) => n + Math.hypot(to.x - from.x, to.y - from.y));
  }
  const up = () => {
    last.current = null;
  };

  return (
    <div>
      <div className="lbl">חתימה של {name}</div>
      <canvas ref={ref} width={W} height={H} className="sign-pad" role="img" aria-label="חלון לחתימה" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      <div className="small muted">חותמים בתוך המסגרת, באצבע או בעכבר.</div>
      {err && <div className="msg err" role="alert">{err}</div>}
      <div className="row" style={{ gap: 8, marginTop: 10 }}>
        <button
          type="button"
          className="jud-btn-primary"
          disabled={!drawn || pending}
          onClick={() =>
            start(async () => {
              const r = await signReport({ competitionId, sessionId, image: ref.current!.toDataURL('image/png') });
              if (!r.ok) setErr(r.message);
            })
          }
        >
          {pending ? '...' : submit}
        </button>
        <button type="button" className="jud-btn-ghost" disabled={!length || pending} onClick={clear}>ניקוי</button>
      </div>
    </div>
  );
}
