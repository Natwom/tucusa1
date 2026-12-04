import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import api, { errMsg } from '../../api/client'
import DashboardLayout from '../../layouts/DashboardLayout'

const STYLE = {
  VOTER_REGISTERED: 'bg-blue-100 text-blue-800',
  VOTER_APPROVED: 'bg-emerald-100 text-emerald-800',
  VOTER_REJECTED: 'bg-rose-100 text-rose-800',
  BALLOT_ISSUED: 'bg-violet-100 text-violet-800',
  DUPLICATE_REGISTRATION_ATTEMPT: 'bg-amber-100 text-amber-800',
}

const GROUPS = [
  ['ALL', 'All', () => true],
  ['REG', 'Registrations', (a) => a === 'VOTER_REGISTERED'],
  ['VER', 'Verifications', (a) => a === 'VOTER_APPROVED' || a === 'VOTER_REJECTED'],
  ['BAL', 'Ballots', (a) => a.startsWith('BALLOT_')],
  ['DUP', 'Duplicate attempts', (a) => a === 'DUPLICATE_REGISTRATION_ATTEMPT'],
]

const pretty = (a) => a.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())

const ago = (iso) => {
  if (!iso) return ''
  const sec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000))
  if (sec < 60) return 'just now'
  if (sec < 3600) return `${Math.floor(sec / 60)} min ago`
  if (sec < 86400) return `${Math.floor(sec / 3600)} h ago`
  return `${Math.floor(sec / 86400)} d ago`
}

export default function MyActivity() {
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [group, setGroup] = useState('ALL')
  const [search, setSearch] = useState('')

  useEffect(() => {
    api.get('/api/clerk/activity', { params: { limit: 300 } })
      .then((r) => setLogs(r.data))
      .catch((e) => setError(errMsg(e, 'Could not load your activity.')))
      .finally(() => setLoading(false))
  }, [])

  const filtered = useMemo(() => {
    const test = GROUPS.find((g) => g[0] === group)[2]
    const needle = search.trim().toLowerCase()
    return logs.filter((l) =>
      test(l.action) &&
      (!needle || `${l.action} ${l.reason || ''} ${l.entity_type || ''} ${l.entity_id || ''}`.toLowerCase().includes(needle)))
  }, [logs, group, search])

  const countFor = (test) => logs.filter((l) => test(l.action)).length

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">My Activity</h1>
        <p className="text-sm text-slate-500">A record of everything you have done in the system.</p>
      </div>

      {error && <p className="mb-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 px-4 py-3 text-sm">{error}</p>}

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm">
        <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100">
          <div className="flex flex-wrap gap-2">
            {GROUPS.map(([key, label, test]) => (
              <button key={key} onClick={() => setGroup(key)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${group === key ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                {label} <span className="opacity-70">{countFor(test)}</span>
              </button>
            ))}
          </div>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search activity…"
                   className="pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm w-64 focus:outline-none focus:ring-2 focus:ring-blue-600/30" />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="px-4 py-3">When</th><th className="px-4 py-3">Action</th><th className="px-4 py-3">Details</th></tr>
            </thead>
            <tbody>
              {filtered.map((l) => (
                <tr key={l.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                  <td className="px-4 py-3 whitespace-nowrap">
                    <p className="text-slate-800">{ago(l.created_at)}</p>
                    <p className="text-xs text-slate-400">{l.created_at ? new Date(l.created_at).toLocaleString() : ''}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${STYLE[l.action] || 'bg-slate-100 text-slate-700'}`}>
                      {pretty(l.action)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {l.reason || (l.entity_type ? `${l.entity_type} #${l.entity_id ?? ''}` : '—')}
                  </td>
                </tr>
              ))}
              {!loading && filtered.length === 0 && (
                <tr><td colSpan="3" className="px-4 py-12 text-center text-slate-400">
                  {logs.length === 0 ? 'No activity yet. Your registrations and ballot issuances will appear here.' : 'Nothing matches your filter.'}
                </td></tr>
              )}
              {loading && <tr><td colSpan="3" className="px-4 py-12 text-center text-slate-400">Loading…</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  )
}