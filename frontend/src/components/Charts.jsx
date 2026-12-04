export function ChartCard({ title, subtitle, className = '', children }) {
  return (
    <section className={`bg-white rounded-2xl border border-slate-100 shadow-sm p-5 ${className}`}>
      <div className="mb-4">
        <h2 className="font-semibold text-slate-800">{title}</h2>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {children}
    </section>
  )
}

export function DonutChart({ data, centerLabel = 'Total', size = 168 }) {
  const total = data.reduce((a, d) => a + d.value, 0)
  const r = 54
  const c = 2 * Math.PI * r
  let offset = 0
  return (
    <div className="flex items-center gap-6 flex-wrap">
      <svg viewBox="0 0 140 140" width={size} height={size} className="shrink-0">
        <circle cx="70" cy="70" r={r} fill="none" stroke="#e2e8f0" strokeWidth="18" />
        {total > 0 && data.map((d) => {
          const len = (d.value / total) * c
          const el = (
            <circle key={d.label} cx="70" cy="70" r={r} fill="none" stroke={d.color} strokeWidth="18"
                    strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset}
                    transform="rotate(-90 70 70)" />
          )
          offset += len
          return el
        })}
        <text x="70" y="68" textAnchor="middle" fontSize="24" fontWeight="700" fill="#0f172a">{total}</text>
        <text x="70" y="85" textAnchor="middle" fontSize="10" fill="#64748b">{centerLabel}</text>
      </svg>
      <ul className="space-y-2 text-sm flex-1 min-w-[150px]">
        {data.map((d) => (
          <li key={d.label} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-slate-600">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: d.color }} />
              {d.label}
            </span>
            <span className="font-semibold text-slate-900">
              {d.value}
              <span className="ml-1 text-xs font-normal text-slate-400">
                {total ? `${Math.round((d.value / total) * 100)}%` : '0%'}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function BarList({ items, color = '#1d4ed8', empty = 'No data yet.' }) {
  if (!items || items.length === 0) return <p className="text-sm text-slate-400 py-6 text-center">{empty}</p>
  const max = Math.max(1, ...items.map((i) => i.value))
  return (
    <ul className="space-y-3">
      {items.map((i) => (
        <li key={i.label}>
          <div className="flex justify-between text-sm mb-1">
            <span className="truncate pr-3 text-slate-700">{i.label}</span>
            <span className="font-semibold text-slate-900">{i.value}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100">
            <div className="h-2 rounded-full transition-all" style={{ width: `${(i.value / max) * 100}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

export function TrendChart({ labels = [], series = [], height = 230 }) {
  const W = 640, H = height, pl = 30, pr = 12, pt = 10, pb = 26
  const max = Math.max(4, ...series.flatMap((s) => s.values))
  const top = Math.ceil(max / 4) * 4
  const n = labels.length
  const x = (i) => pl + (n <= 1 ? 0 : (i * (W - pl - pr)) / (n - 1))
  const y = (v) => pt + (1 - v / top) * (H - pt - pb)
  const step = Math.max(1, Math.ceil(n / 7))
  return (
    <div>
      <div className="flex gap-4 mb-2 text-xs text-slate-600">
        {series.map((s) => (
          <span key={s.name} className="flex items-center gap-1.5">
            <span className="w-3 h-1 rounded" style={{ background: s.color }} />{s.name}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
        {[0, 1, 2, 3, 4].map((t) => {
          const v = (top / 4) * t
          return (
            <g key={t}>
              <line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} stroke="#e2e8f0" strokeDasharray={t === 0 ? '' : '3 3'} />
              <text x={pl - 6} y={y(v) + 3} textAnchor="end" fontSize="10" fill="#94a3b8">{v}</text>
            </g>
          )
        })}
        {labels.map((l, i) => (i % step === 0 || i === n - 1) && (
          <text key={l} x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill="#94a3b8">{l.slice(5)}</text>
        ))}
        {series.map((s) => {
          const line = s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join(' ')
          const area = `${line} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z`
          return (
            <g key={s.name}>
              <path d={area} fill={s.color} opacity="0.10" />
              <path d={line} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
              {s.values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r="2.8" fill="#fff" stroke={s.color} strokeWidth="2" />)}
            </g>
          )
        })}
      </svg>
    </div>
  )
}