'use client';

export default function PrintButton({ label }: { label: string }) {
  return <button type="button" className="jud-btn-primary" onClick={() => window.print()}>{label}</button>;
}
