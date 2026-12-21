'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NO_PHOTO_LOGO } from '@/lib/photo';

const SIZE = 140;

// שם שופט/ת שמציג תמונה קטנה בריחוף עם העכבר, או בנגיעה/מקלדת. בלי תמונה בכרטיס מוצג לוגו האיגוד.
export default function JudgeName({ name, src }: { name: string; src: string | null }) {
  const btn = useRef<HTMLButtonElement>(null);
  const mouse = useRef(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  const open = () => {
    const r = btn.current!.getBoundingClientRect();
    const below = r.bottom + 6;
    setPos({
      top: below + SIZE > window.innerHeight - 8 ? Math.max(8, r.top - SIZE - 6) : below,
      left: Math.min(Math.max(8, r.right - SIZE), window.innerWidth - SIZE - 8),
    });
  };

  const shown = pos !== null;
  useEffect(() => {
    if (!shown) return;
    const close = () => setPos(null);
    const outside = (e: PointerEvent) => !btn.current?.contains(e.target as Node) && close();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('scroll', close, true);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('scroll', close, true);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', esc);
    };
  }, [shown]);

  return (
    <>
      <button
        ref={btn}
        type="button"
        className="judge-name"
        aria-expanded={shown}
        onPointerEnter={(e) => {
          mouse.current = e.pointerType === 'mouse';
          if (mouse.current) open();
        }}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setPos(null)}
        onBlur={() => setPos(null)}
        onClick={(e) => {
          // בעכבר הריחוף כבר פתח. detail=0: הפעלה מהמקלדת
          if (mouse.current && e.detail > 0) return;
          if (shown) setPos(null);
          else open();
        }}
      >
        {name}
      </button>
      {pos &&
        createPortal(
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src ?? NO_PHOTO_LOGO} alt={src ? `תמונה של ${name}` : 'לוגו איגוד השחייה בישראל'} className={src ? 'judge-pop' : 'judge-pop logo-photo'} style={{ top: pos.top, left: pos.left, width: SIZE, height: SIZE }} />,
          document.body,
        )}
    </>
  );
}
