// ספירת שורות ליד סינון/חיפוש: "143 שורות", ובסינון פעיל "12 מתוך 143 שורות"
// one/many מחליפים את המילה, למשל "הצגה אחת" / "הצגות"

export default function RowCount({ shown, total, one = 'שורה אחת', many = 'שורות' }: { shown: number; total: number; one?: string; many?: string }) {
  const label = total === 1 ? one : `${total} ${many}`;
  return (
    <span className="small muted" role="status" style={{ whiteSpace: 'nowrap' }}>
      {shown === total ? label : `${shown} מתוך ${label}`}
    </span>
  );
}
