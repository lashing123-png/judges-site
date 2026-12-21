// מספר טלפון שאפשר ללחוץ עליו כדי לחייג (בטלפון)
export default function Phone({ value }: { value: string }) {
  if (!value) return <>—</>;
  const tel = value.replace(/[^\d+]/g, '');
  return (
    <a href={`tel:${tel}`} className="jud-mono" dir="ltr" style={{ whiteSpace: 'nowrap', unicodeBidi: 'isolate' }}>
      {value}
    </a>
  );
}
