import { useEffect, useState } from 'react'
import { Download, FileText, FileSpreadsheet } from 'lucide-react'
import api, { errMsg } from '../api/client'
import { useAuth } from '../context/AuthContext'
import StatCard from '../components/StatCard'
import { ChartCard } from '../components/Charts'
import DashboardLayout from '../layouts/DashboardLayout'
import { Users, BadgeCheck, Vote, Clock } from 'lucide-react'

const REPORTS = [
  { key: 'all', label: 'Complete Voter Register', note: 'Every registered student', path: 'voters', params: {} },
  { key: 'approved', label: 'Approved Voters', note: 'Verified and approved', path: 'voters', params: { status: 'APPROVED' } },
  { key: 'issued', label: 'Voters With Ballots Issued', note: 'Already received ballots', path: 'voters', params: { status: 'BALLOT ISSUED' } },
  { key: 'pending', label: 'Pending Supervisor Review', note: 'Flagged registrations', path: 'voters', params: { status: 'PENDING_REVIEW' } },
  { key: 'new', label: 'Awaiting Verification', note: 'Registered, not yet verified', path: 'voters', params: { status: 'NEW' } },
  { key: 'rejected', label: 'Rejected Voters', note: 'With rejection decision', path: 'voters', params: { status: 'REJECTED' } },
  { key: 'ballots', label: 'Ballot Issuance Log', note: 'Every issuance and reissue', path: 'ballots', params: {} },
  { key: 'audit', label: 'Audit Log', note: 'Administrators only', path: 'audit', params: {}, adminOnly: true },
]

export default function ReportsPage() {
  const { user } = useAuth()
  const isAdmin = user.role === 'SUPER_ADMIN'
  const available = REPORTS.filter((r) => !r.adminOnly || isAdmin)

  const [selected, setSelected] = useState('all')
  const [format, setFormat] = useState('xlsx')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [summary, setSummary] = useState(null)

  useEffect(() => { api.get('/api/reports/summary').then((r) => setSummary(r.data)).catch(() => {}) }, [])

  const download = async () => {
    const rep = available.find((r) => r.key === selected)
    setBusy(true); setError('')
    try {
      const res = await api.get(`/api/reports/${rep.path}`, { params: { format, ...rep.params }, responseType: 'blob' })
      const url = URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement('a')
      a.href = url; a.download = `tucusa-${rep.key}.${format}`; a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      setError(e.response?.status === 403 ? 'You do not have access to this report.' : 'Report generation failed. Please try again.')
    } finally { setBusy(false) }
  }

  const Table = ({ title, rows }) => (
    <ChartCard title={title} subtitle="Registered students and ballots issued">
      {rows?.length ? (
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
            <tr><th className="pb-2">Name</th><th className="pb-2 text-right">Voters</th><th className="pb-2 text-right">Issued</th><th className="pb-2 w-28"></th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className="border-t border-slate-100">
                <td className="py-2 text-slate-800">{r.name}</td>
                <td className="py-2 text-right font-semibold">{r.voters}</td>
                <td className="py-2 text-right text-slate-600">{r.ballots_issued}</td>
                <td className="py-2 pl-3">
                  <div className="h-1.5 rounded-full bg-slate-100">
                    <div className="h-1.5 rounded-full bg-blue-600" style={{ width: `${r.voters ? (r.ballots_issued / r.voters) * 100 : 0}%` }} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="text-sm text-slate-400 py-4 text-center">No data yet.</p>}
    </ChartCard>
  )

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Reports & Exports</h1>
        <p className="text-sm text-slate-500">Download official registers and logs as Excel or PDF.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Registered" value={summary?.total_registered} icon={Users} />
        <StatCard title="Approved" value={summary?.approved} icon={BadgeCheck} />
        <StatCard title="Ballots Issued" value={summary?.ballot_issued} icon={Vote} />
        <StatCard title="Pending Review" value={summary?.pending_review} icon={Clock} />
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 mb-6">
        <h2 className="font-semibold text-slate-800 mb-4">Choose a report</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          {available.map((r) => (
            <button key={r.key} onClick={() => setSelected(r.key)}
                    className={`text-left rounded-xl border p-4 transition ${selected === r.key ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-600/20' : 'border-slate-200 hover:bg-slate-50'}`}>
              <p className="text-sm font-semibold text-slate-800">{r.label}</p>
              <p className="text-xs text-slate-500 mt-1">{r.note}</p>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex rounded-lg border border-slate-200 overflow-hidden">
            {[['xlsx', 'Excel', FileSpreadsheet], ['pdf', 'PDF', FileText]].map(([f, label, Icon]) => (
              <button key={f} onClick={() => setFormat(f)}
                      className={`flex items-center gap-2 px-4 py-2 text-sm font-medium ${format === f ? 'bg-blue-700 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}>
                <Icon size={15} /> {label}
              </button>
            ))}
          </div>
          <button onClick={download} disabled={busy}
                  className="flex items-center gap-2 px-6 py-2 bg-blue-700 text-white rounded-lg text-sm font-semibold hover:bg-blue-800 disabled:opacity-60">
            <Download size={15} /> {busy ? 'Generating…' : 'Download report'}
          </button>
        </div>
        {error && <p className="text-sm text-rose-600 mt-4">{error}</p>}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Table title="By institution" rows={summary?.by_institution} />
        <Table title="By sub-county" rows={summary?.by_sub_county} />
      </div>
    </DashboardLayout>
  )
}