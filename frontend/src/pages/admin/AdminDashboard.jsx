import { useCallback, useEffect, useState } from 'react'
import { Users, UserCheck, ShieldCheck, GraduationCap, BadgeCheck, Clock, Flag, Vote, RefreshCw } from 'lucide-react'
import api, { errMsg } from '../../api/client'
import StatCard from '../../components/StatCard'
import { ChartCard, DonutChart, BarList, TrendChart } from '../../components/Charts'
import DashboardLayout from '../../layouts/DashboardLayout'

const STATUS_PILL = {
  SETUP: 'bg-slate-100 text-slate-700',
  ACTIVE: 'bg-emerald-100 text-emerald-800',
  CLOSED: 'bg-rose-100 text-rose-800',
}

const pretty = (a) => (a || '').replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())

export default function AdminDashboard() {
  const [s, setS] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try { setS((await api.get('/api/admin/stats')).data) }
    catch (e) { setError(errMsg(e, 'Could not load dashboard data.')) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

  const v = (key) => (s ? s[key] ?? 0 : '…')
  const cards = [
    ['Total System Users', 'total_users', Users],
    ['Active Clerks', 'active_clerks', UserCheck],
    ['Supervisors', 'supervisors', ShieldCheck],
    ['Registered Students', 'total_registered', GraduationCap],
    ['Approved Voters', 'approved', BadgeCheck],
    ['Pending Reviews', 'pending_review', Clock],
    ['Flagged Registrations', 'flagged', Flag],
    ['Ballots Issued', 'ballot_issued', Vote],
  ]

  const statusData = s ? [
    { label: 'Ballot issued', value: s.ballot_issued, color: '#1d4ed8' },
    { label: 'Approved, awaiting ballot', value: s.approved_awaiting_ballot, color: '#10b981' },
    { label: 'Pending supervisor review', value: s.pending_review, color: '#f59e0b' },
    { label: 'Rejected', value: s.rejected, color: '#f43f5e' },
    { label: 'New / unverified',
      value: Math.max(0, s.total_registered - s.approved - s.pending_review - s.rejected), color: '#94a3b8' },
  ] : []

  const roleData = s ? [
    { label: 'Clerks', value: s.clerks, color: '#1d4ed8' },
    { label: 'Supervisors', value: s.supervisors, color: '#0ea5e9' },
    { label: 'Administrators', value: s.admins, color: '#8b5cf6' },
  ] : []

  return (
    <DashboardLayout>
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Administrative Dashboard</h1>
          <p className="text-sm text-slate-500">Live overview of users, registrations and ballot issuance.</p>
        </div>
        <button onClick={load} disabled={loading}
                className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {error && (
        <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 px-4 py-3 text-sm">
          <p className="font-semibold">Dashboard data failed to load</p>
          <p>{error}</p>
        </div>
      )}

      {s?.election && (
        <div className="mb-6 flex items-center justify-between flex-wrap gap-2 rounded-2xl bg-gradient-to-r from-blue-800 to-blue-600 text-white px-6 py-4 shadow-sm">
          <div>
            <p className="text-xs uppercase tracking-wide text-blue-200">Current election</p>
            <p className="text-lg font-semibold">{s.election.election_name || 'Not configured yet'}</p>
            {s.election.election_date && (
              <p className="text-xs text-blue-100">{new Date(s.election.election_date).toLocaleString()}</p>
            )}
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-bold ${STATUS_PILL[s.election.election_status] || STATUS_PILL.SETUP}`}>
            {s.election.election_status}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {cards.map(([title, key, Icon]) => <StatCard key={key} title={title} value={v(key)} icon={Icon} />)}
      </div>

      <div className="grid lg:grid-cols-3 gap-6 mb-6">
        <ChartCard className="lg:col-span-2" title="Registrations vs ballots issued" subtitle="Last 14 days">
          {s ? (
            <TrendChart labels={s.trend.labels} series={[
              { name: 'Registered', color: '#1d4ed8', values: s.trend.registered },
              { name: 'Ballots issued', color: '#10b981', values: s.trend.issued },
            ]} />
          ) : <p className="text-sm text-slate-400">Loading…</p>}
        </ChartCard>
        <ChartCard title="Voter status" subtitle="All registered students">
          {s ? <DonutChart data={statusData} centerLabel="students" /> : <p className="text-sm text-slate-400">Loading…</p>}
        </ChartCard>
      </div>

      <div className="grid lg:grid-cols-3 gap-6 mb-6">
        <ChartCard title="Top institutions" subtitle="Students registered (typed by clerks)">
          <BarList items={s?.by_institution} color="#1d4ed8" empty="No registrations yet." />
        </ChartCard>
        <ChartCard title="Top sub-counties" subtitle="Students registered (typed by clerks)">
          <BarList items={s?.by_sub_county} color="#0ea5e9" empty="No registrations yet." />
        </ChartCard>
        <ChartCard title="System users by role" subtitle={s ? `${s.users_active} of ${s.total_users} active` : ''}>
          {s ? <DonutChart data={roleData} centerLabel="users" size={150} /> : <p className="text-sm text-slate-400">Loading…</p>}
        </ChartCard>
      </div>

      <ChartCard title="Recent activity" subtitle="Latest audit log entries">
        {s?.recent_activity?.length ? (
          <ul className="divide-y divide-slate-100">
            {s.recent_activity.map((a) => (
              <li key={a.id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                <div>
                  <span className="font-medium text-slate-800">{pretty(a.action)}</span>
                  <span className="text-slate-500"> · {a.username || 'system'}</span>
                  {a.reason && <span className="text-slate-400"> · {a.reason}</span>}
                </div>
                <span className="text-xs text-slate-400 whitespace-nowrap">
                  {a.created_at ? new Date(a.created_at).toLocaleString() : ''}
                </span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-slate-400">No activity yet.</p>}
      </ChartCard>
    </DashboardLayout>
  )
}