import { statusLabel } from '@/lib/format';

const tone: Record<string, string> = {
  active: 'success',
  scheduled: 'info',
  completed: 'muted',
  cancelled: 'danger',
  maintenance: 'warn',
  inactive: 'muted',
  on_leave: 'warn',
  open: 'danger',
  acknowledged: 'warn',
  resolved: 'success',
  stale: 'warn',
  offline: 'danger',
  live: 'success',
};

export default function StatusBadge({ status, label }: { status?: string | null; label?: string }) {
  const key = status || 'unknown';
  return <span className={`badge badge-${tone[key] || 'muted'}`}>{label || statusLabel(key)}</span>;
}
