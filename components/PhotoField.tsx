'use client';

import { useRef, useState, useTransition } from 'react';
import { NO_PHOTO_LOGO } from '@/lib/photo';
import { removePhoto, uploadPhoto } from '@/actions/photo';

const MAX_SIDE = 640;

// מקטין ושומר כ-JPEG: קובץ קטן, בכיוון הנכון, ובלי נתוני המיקום שהטלפון מצרף לתמונה
async function shrink(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff'; // רקע לתמונות PNG שקופות
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.85));
    if (!blob) throw new Error('encode');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function PhotoField({ userId, src, name }: { userId: string; src: string | null; name: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png'].includes(file.type)) return setMsg({ ok: false, message: 'אפשר להעלות רק תמונת JPEG או PNG' });
    setMsg(null);
    start(async () => {
      let blob: Blob;
      try {
        blob = await shrink(file);
      } catch {
        return setMsg({ ok: false, message: 'לא הצלחנו לקרוא את התמונה. נסו קובץ אחר.' });
      }
      const fd = new FormData();
      fd.set('photo', blob, 'photo.jpg');
      try {
        setMsg(await uploadPhoto(userId, fd));
      } catch {
        setMsg({ ok: false, message: 'ההעלאה נכשלה. בדקו את החיבור ונסו שוב.' });
      }
    });
  };

  const remove = () => {
    if (!confirm('להסיר את התמונה?')) return;
    start(async () => setMsg(await removePhoto(userId)));
  };

  return (
    <div className="row" style={{ gap: 16, marginBottom: 18 }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={`תמונה של ${name}`} className="judge-photo" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={NO_PHOTO_LOGO} alt="לוגו איגוד השחייה בישראל" className="judge-photo logo-photo" />
      )}
      <div>
        <div className="row">
          <button type="button" className="jud-btn-ghost" disabled={pending} onClick={() => input.current?.click()}>
            {pending ? 'שומר…' : src ? 'החלפת תמונה' : 'הוספת תמונה'}
          </button>
          {src && <button type="button" className="jud-btn-ghost sm" disabled={pending} onClick={remove}>הסרה</button>}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png"
          hidden
          aria-label="בחירת תמונה"
          onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = ''; // כדי שאפשר יהיה לבחור שוב את אותו קובץ
          }}
        />
        <p className={msg ? 'small' : 'small muted'} role="status" style={{ marginTop: 6, color: msg && !msg.ok ? 'var(--lock)' : undefined }}>
          {msg?.message ?? 'קובץ JPEG או PNG. נשמר מיד.'}
        </p>
      </div>
    </div>
  );
}
