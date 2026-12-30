'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';

const W = 900;
const H = 300;
const MIN_LENGTH = 80; // כדי לא לקבל חתימה ריקה או נקודה

// חלון חתימה באצבע, בעט או בעכבר. onChange מקבל תמונת PNG, או טקסט ריק כשאין חתימה.
// הקנבס בגודל קבוע, כך שסיבוב הטלפון לא מוחק את החתימה
export default function SignatureCanvas({ label, disabled, onChange }: { label: string; disabled?: boolean; onChange: (image: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const length = useRef(0);
  const [touched, setTouched] = useState(false);

  function blank() {
    const c = ref.current!.getContext('2d')!;
    c.fillStyle = '#fff';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = '#122629';
    c.lineWidth = 4;
    c.lineCap = c.lineJoin = 'round';
    last.current = null;
    length.current = 0;
  }
  useEffect(blank, []);

  const at = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height };
  };
  function down(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0 || disabled) return;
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
    length.current += Math.hypot(to.x - from.x, to.y - from.y);
  }
  function up() {
    if (!last.current) return;
    last.current = null;
    setTouched(length.current > 0);
    if (length.current > MIN_LENGTH) onChange(ref.current!.toDataURL('image/png'));
  }

  return (
    <div>
      <div className="row between" style={{ maxWidth: 600, marginBottom: 4 }}>
        <span className="lbl" style={{ margin: 0 }}>{label}</span>
        <button
          type="button"
          className="jud-btn-ghost sm"
          disabled={!touched || disabled}
          onClick={() => {
            blank();
            setTouched(false);
            onChange('');
          }}
        >
          ניקוי
        </button>
      </div>
      <canvas ref={ref} width={W} height={H} className="sign-pad" role="img" aria-label={`חלון לחתימה: ${label}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      <div className="small muted">חותמים בתוך המסגרת, באצבע או בעכבר.</div>
    </div>
  );
}
