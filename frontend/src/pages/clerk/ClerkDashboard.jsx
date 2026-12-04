import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { UserPlus, Search, BadgeCheck, Vote, Clock, GraduationCap, RefreshCw, ArrowRight } from 'lucide-react'
import api, { errMsg } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import StatCard from '../../components/StatCard'
import StatusBadge from '../../components/StatusBadge'
import { ChartCard, DonutChart } from '../../components/Charts'
import DashboardLayout from '../../layouts/DashboardLayout'

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export default function ClerkDashboard() {
  const { user } = useAuth()
  const [s, setS] = useState(null)
  const [recent, setRecent] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const [stats, mine] = await Promise.all([
        api.get('/api/clerk/stats'),
        api.get('/api/clerk/voters', { params: { mine: true, limit: 6 } }),
      ])
      setS(stats.data); setRecent(mine.data)
    } catch (e) { setError(errMsg(e, 'Could not load your dashboard.')) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

  const statusData = s ? [
    { label: 'Ballot issued', value: s.ballot_issued, color: '#1d4ed8' },
    { label: 'Approved, awaiting ballot', value: s.approved_awaiting_ballot, color: '#10b981' },
    { label: 'Pending supervisor review', value: s.pending_review, color: '#f59e0b' },
    { label: 'Rejected', value: s.rejected, color: '#f43f5e' },
    { label: 'To verify', value: Math.max(0, s.total_registered - s.approved - s.pending_review - s.rejected), color: '#94a3b8' },
  ] : []

  return (
    <DashboardLayout>
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{greeting()}, {user.full_name.split(' ')[0]}</h1>
          <p className="text-sm text-slate-500">Here is where the registration desk stands right now.</p>
        </div>
        <button onClick={load} disabled={loading}
                className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60">
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {error && <p className="mb-6 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 px-4 py-3 text-sm">{error}</p>}

      <div className="grid sm:grid-cols-2 gap-4 mb-6">
        <Link to="/clerk/register"
              className="group flex items-center justify-between rounded-2xl bg-gradient-to-br from-blue-700 to-blue-600 text-white p-6 shadow-sm hover:shadow-md transition">
          <div className="flex items-center gap-4">
            <span className="w-12 h-12 rounded-xl bg-white/15 grid place-items-center"><UserPlus className="w-6 h-6" /></span>
            <div>
              <p className="font-semibold text-lg">Register a student</p>
              <p className="text-sm text-blue-100">Add a new voter to the register</p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 opacity-70 group-hover:translate-x-1 transition" />
        </Link>
        <Link to="/clerk/search"
              className="group flex items-center justify-between rounded-2xl bg-white border border-slate-200 p-6 shadow-sm hover:shadow-md transition">
          <div className="flex items-center gap-4">
            <span className="w-12 h-12 rounded-xl bg-blue-50 text-blue-700 grid place-items-center"><Search className="w-6 h-6" /></span>
            <div>
              <p className="font-semibold text-lg text-slate-900">Verify & issue ballots</p>
              <p className="text-sm text-slate-500">Find a student, approve and issue</p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-slate-400 group-hover:translate-x-1 transition" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Total Registered" value={s?.total_registered} icon={GraduationCap} />
        <StatCard title="Awaiting Ballot" value={s?.approved_awaiting_ballot} icon={Clock} />
        <StatCard title="Ballots Issued" value={s?.ballot_issued} icon={Vote} />
        <StatCard title="Approved" value={s?.approved} icon={BadgeCheck} />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <ChartCard title="Voter status" subtitle="All registered students">
          {s ? <DonutChart data={statusData} centerLabel="students" /> : <p className="text-sm text-slate-400">Loading…</p>}
        </ChartCard>

        <ChartCard title="Your contribution" subtitle="What you have done so far">
          <div className="space-y-4">
            <div className="rounded-xl bg-blue-50 p-4">
              <p className="text-xs text-blue-700 font-medium">Students you registered</p>
              <p className="text-3xl font-bold text-blue-900">{s?.registered_by_me ?? 0}</p>
            </div>
            <div className="rounded-xl bg-violet-50 p-4">
              <p className="text-xs text-violet-700 font-medium">Ballots you issued</p>
              <p className="text-3xl font-bold text-violet-900">{s?.ballots_issued_by_me ?? 0}</p>
            </div>
          </div>
        </ChartCard>

        <ChartCard title="Recently registered by you" subtitle="Latest 6">
          {recent.length ? (
            <ul className="divide-y divide-slate-100">
              {recent.map((v) => (
                <li key={v.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{v.full_name}</p>
                    <p className="text-xs text-slate-400 truncate">{v.institution}</p>
                  </div>
                  <StatusBadge status={v.verification_status} />
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-400 py-6 text-center">You haven't registered anyone yet.</p>}
        </ChartCard>
      </div>
    </DashboardLayout>
  )
}