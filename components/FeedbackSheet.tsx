import type { ReactNode } from 'react';

// עמוד מהטופס המקורי; השדות מונחים מעליו לפי lib/feedbackSheet
export default function FeedbackSheet({ page, children }: { page: 1 | 2; children: ReactNode }) {
  return (
    <div className="fbo-scroll">
      <div className="fbo" dir="rtl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/files/trainee-feedback-${page}.png`} alt={page === 1 ? 'טופס משוב לחניכה בשיפוט' : 'הערכה לפי תפקיד'} />
        {children}
      </div>
    </div>
  );
}
