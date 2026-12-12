// ספירת שורות ליד סינון/חיפוש: "143 שורות", ובסינון פעיל "12 מתוך 143 שורות"
const rowsLabel = (n: number) => (n === 1 ? 'שורה אחת' : `${n} שורות`);

export default function RowCount({ shown, total }: { shown: number; total: number }) {
  return (
    <span className="small muted" role="status" style={{ whiteSpace: 'nowrap' }}>
      {shown === total ? rowsLabel(total) : `${shown} מתוך ${rowsLabel(total)}`}
    </span>
  );
}
