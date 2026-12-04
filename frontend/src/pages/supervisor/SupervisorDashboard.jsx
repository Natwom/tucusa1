import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Users, BadgeCheck, Vote, Clock, RefreshCw, ArrowRight } from 'lucide-react'
import api, { errMsg } from '../../api/client'
import StatCard from '../../components/StatCard'
import StatusBadge from '../../components/StatusBadge'
import { ChartCard, DonutChart, BarList } from '../../components/Charts'
import DashboardLayout from '../../layouts/DashboardLayout'

export default function SupervisorDashboard() {
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try { setD((await api.get('/api/supervisor/monitor')).data) }
    catch (e) { setError(errMsg(e, 'Could not load dashboard data.')) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

  const statusData = d ? [
    { label: 'Ballot issued', value: d.ballot_issued, color: '#1d4ed8' },
    { label: 'Approved, awaiting ballot', value: d.approved_awaiting_ballot, color: '#10b981' },
    { label: 'Pending your review', value: d.pending_review, color: '#f59e0b' },
    { label: 'Rejected', value: d.rejected, color: '#f43f5e' },
    { label: 'New / unverified', value: Math.max(0, d.total_registered - d.approved - d.pending_review - d.rejected), color: '#94a3b8' },
  ] : []

  const funnel = d ? [
    { label: 'Registered', value: d.total_registered },
    { label: 'Approved', value: d.approved },
    { label: 'Ballots issued', value: d.ballot_issued },
    { label: 'Flagged', value: d.flagged },
    { label: 'Rejected', value: d.rejected },
  ] : []

  const pct = d && d.approved ? Math.round((d.ballot_issued / d.approved) * 100) : 0

  return (
    <DashboardLayout>
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Election Supervisor Dashboard</h1>
          <p className="text-sm text-slate-500">Live monitoring of registrations, approvals and ballot issuance.</p>
        </div>
        <button onClick={load} disabled={loading}
                className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {error && <p className="mb-6 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 px-4 py-3 text-sm">{error}</p>}

      {d?.pending_review > 0 && (
        <Link to="/supervisor/review"
              className="mb-6 flex items-center justify-between rounded-2xl bg-amber-50 border border-amber-200 px-5 py-4 text-amber-900 hover:bg-amber-100 transition">
          <span className="text-sm"><b>{d.pending_review}</b> registration{d.pending_review === 1 ? '' : 's'} waiting for your decision</span>
          <span className="flex items-center gap-1 text-sm font-semibold">Open review queue <ArrowRight size={15} /></span>
        </Link>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Total Registrations" value={d?.total_registered} icon={Users} />
        <StatCard title="Approved Voters" value={d?.approved} icon={BadgeCheck} />
        <StatCard title="Ballots Issued" value={d?.ballot_issued} icon={Vote} />
        <StatCard title="Awaiting Ballot" value={d?.awaiting_ballot} icon={Clock} />
      </div>

      <div className="grid lg:grid-cols-3 gap-6 mb-6">
        <ChartCard className="lg:col-span-2" title="Registration overview" subtitle="Students at each stage">
          <BarList items={funnel} color="#1d4ed8" empty="No registrations yet." />
          <div className="mt-6">
            <div className="flex justify-between text-xs text-slate-500 mb-1">
              <span>Ballot issuance progress (issued / approved)</span><span className="font-semibold text-slate-800">{pct}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100">
              <div className="h-2.5 rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </ChartCard>
        <ChartCard title="Voter status" subtitle="All registered students">
          {d ? <DonutChart data={statusData} centerLabel="students" /> : <p className="text-sm text-slate-400">Loading…</p>}
        </ChartCard>
      </div>

      <ChartCard title="Recent ballot issuance" subtitle="Latest 8 issuances">
        {d?.recent_issuance?.length ? (
          <table className="w-full text-sm">
            <tbody>
              {d.recent_issuance.map((i) => (
                <tr key={i.issuance_reference} className="border-t border-slate-100 first:border-0">
                  <td className="py-2.5 font-medium text-slate-800">{i.voter_name}</td>
                  <td className="py-2.5 font-mono text-xs text-slate-500">{i.issuance_reference}</td>
                  <td className="py-2.5 text-xs text-slate-400">{i.issued_at ? new Date(i.issued_at).toLocaleString() : ''}</td>
                  <td className="py-2.5 text-right"><StatusBadge status={i.status === 'ISSUED' ? 'BALLOT ISSUED' : i.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="text-sm text-slate-400 py-6 text-center">No ballots issued yet.</p>}
      </ChartCard>
    </DashboardLayout>
  )
}