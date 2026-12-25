import { signState } from '@/lib/utils';

export default function SignChip({ sign }: { sign: ReturnType<typeof signState> }) {
  if (sign.signed) return <span className="jud-chip chip-signed">✓ הדוח נחתם</span>;
  return sign.done > 0 ? <span className="jud-chip chip-tint">נחתמו {sign.done} מתוך {sign.total} הצגות</span> : null;
}
