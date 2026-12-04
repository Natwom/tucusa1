const COLORS = {
  NEW: 'bg-sky-100 text-sky-800',
  'PENDING REVIEW': 'bg-amber-100 text-amber-800',
  APPROVED: 'bg-emerald-100 text-emerald-800',
  REJECTED: 'bg-rose-100 text-rose-800',
  FLAGGED: 'bg-orange-100 text-orange-800',
  'BALLOT ISSUED': 'bg-violet-100 text-violet-800',
}

export default function StatusBadge({ status }) {
  const label = (status || '').replace(/_/g, ' ')   // PENDING_REVIEW -> PENDING REVIEW
  return (
    <span className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${COLORS[label] || 'bg-slate-100 text-slate-700'}`}>
      {label}
    </span>
  )
}