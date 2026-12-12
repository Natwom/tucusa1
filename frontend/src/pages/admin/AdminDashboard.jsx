import { useCallback, useEffect, useState } from 'react'
import {
  Users, UserCheck, ShieldCheck, GraduationCap, BadgeCheck, Clock, Flag, Vote,
  RefreshCw, CalendarDays, Activity, AlertTriangle, Inbox, Landmark,
} from 'lucide-react'
import api, { errMsg } from '../../api/client'
import StatCard from '../../components/StatCard'
import { ChartCard, DonutChart, BarList, TrendChart } from '../../components/Charts'
import DashboardLayout from '../../layouts/DashboardLayout'

const STATUS_STYLE = {
  SETUP: { pill: 'bg-slate-100 text-slate-700 ring-slate-200', dot: 'bg-slate-400' },
  ACTIVE: { pill: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500' },
  CLOSED: { pill: 'bg-rose-50 text-rose-700 ring-rose-200', dot: 'bg-rose-500' },
}

const pretty = (a) =>
  (a || '').replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())

const formatDateTime = (d) =>
  d
    ? new Date(d).toLocaleString(undefined, {
        day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
      })
    : ''

const formatTime = (d) =>
  d ? d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : ''

function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-lg bg-slate-100 ${className}`} />
}

function ChartSkeleton({ height = 'h-48' }) {
  return <Skeleton className={`w-full ${height}`} />
}

function SectionLabel({ children }) {
  return (
    <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
      {children}
    </h2>
  )
}

export default function AdminDashboard() {
  const [s, setS] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [updatedAt, setUpdatedAt] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setS((await api.get('/api/admin/stats')).data)
      setUpdatedAt(new Date())
    } catch (e) {
      setError(errMsg(e, 'Could not load dashboard data.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const v = (key) => (s ? s[key] ?? 0 : '-')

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

  const statusData = s
    ? [
        { label: 'Ballot issued', value: s.ballot_issued, color: '#1d4ed8' },
        { label: 'Approved, awaiting ballot', value: s.approved_awaiting_ballot, color: '#10b981' },
        { label: 'Pending supervisor review', value: s.pending_review, color: '#f59e0b' },
        { label: 'Rejected', value: s.rejected, color: '#f43f5e' },
        {
          label: 'New / unverified',
          value: Math.max(0, s.total_registered - s.approved - s.pending_review - s.rejected),
          color: '#94a3b8',
        },
      ]
    : []

  const roleData = s
    ? [
        { label: 'Clerks', value: s.clerks, color: '#1d4ed8' },
        { label: 'Supervisors', value: s.supervisors, color: '#0ea5e9' },
        { label: 'Administrators', value: s.admins, color: '#8b5cf6' },
      ]
    : []

  const electionStyle = STATUS_STYLE[s?.election?.election_status] || STATUS_STYLE.SETUP

  return (
    <DashboardLayout>
      {/* Page header */}
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Administrative Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Overview of system users, voter registrations and ballot issuance.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {updatedAt && (
            <span className="hidden text-xs text-slate-400 sm:inline">
              Last updated {formatTime(updatedAt)}
            </span>
          )}
          <button
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            {loading ? 'Refreshing' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <div className="flex-1">
            <p className="font-semibold">Dashboard data failed to load</p>
            <p className="text-rose-700">{error}</p>
          </div>
          <button
            onClick={load}
            className="rounded-md border border-rose-200 bg-white px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
          >
            Retry
          </button>
        </div>
      )}

      {/* Election banner */}
      {loading && !s ? (
        <Skeleton className="mb-8 h-24 w-full rounded-2xl" />
      ) : (
        s?.election && (
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <Landmark size={22} />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Current election
                </p>
                <p className="text-lg font-semibold text-slate-900">
                  {s.election.election_name || 'Not configured yet'}
                </p>
                {s.election.election_date && (
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                    <CalendarDays size={13} />
                    {formatDateTime(s.election.election_date)}
                  </p>
                )}
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${electionStyle.pill}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${electionStyle.dot}`} />
              {pretty(s.election.election_status)}
            </span>
          </div>
        )
      )}

      {/* Key figures */}
      <SectionLabel>Key figures</SectionLabel>
      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(([title, key, Icon]) => (
          <StatCard key={key} title={title} value={v(key)} icon={Icon} />
        ))}
      </div>

      {/* Trends */}
      <SectionLabel>Registrations and voter status</SectionLabel>
      <div className="mb-8 grid gap-6 lg:grid-cols-3">
        <ChartCard
          className="lg:col-span-2"
          title="Registrations vs ballots issued"
          subtitle="Last 14 days"
        >
          {s ? (
            <TrendChart
              labels={s.trend.labels}
              series={[
                { name: 'Registered', color: '#1d4ed8', values: s.trend.registered },
                { name: 'Ballots issued', color: '#10b981', values: s.trend.issued },
              ]}
            />
          ) : (
            <ChartSkeleton height="h-56" />
          )}
        </ChartCard>

        <ChartCard title="Voter status" subtitle="All registered students">
          {s ? (
            <DonutChart data={statusData} centerLabel="students" />
          ) : (
            <ChartSkeleton height="h-56" />
          )}
        </ChartCard>
      </div>

      {/* Breakdown */}
      <SectionLabel>Breakdown</SectionLabel>
      <div className="mb-8 grid gap-6 lg:grid-cols-3">
        <ChartCard title="Top institutions" subtitle="Students registered (typed by clerks)">
          {s ? (
            <BarList items={s.by_institution} color="#1d4ed8" empty="No registrations yet." />
          ) : (
            <ChartSkeleton />
          )}
        </ChartCard>

        <ChartCard title="Top sub-counties" subtitle="Students registered (typed by clerks)">
          {s ? (
            <BarList items={s.by_sub_county} color="#0ea5e9" empty="No registrations yet." />
          ) : (
            <ChartSkeleton />
          )}
        </ChartCard>

        <ChartCard
          title="System users by role"
          subtitle={s ? `${s.users_active} of ${s.total_users} active` : ''}
        >
          {s ? (
            <DonutChart data={roleData} centerLabel="users" size={150} />
          ) : (
            <ChartSkeleton />
          )}
        </ChartCard>
      </div>

      {/* Recent activity */}
      <SectionLabel>Audit trail</SectionLabel>
      <ChartCard title="Recent activity" subtitle="Latest audit log entries">
        {!s ? (
          <div className="space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : s.recent_activity?.length ? (
          <ul className="divide-y divide-slate-100">
            {s.recent_activity.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                    <Activity size={15} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">
                      {pretty(a.action)}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      By {a.username || 'system'}
                      {a.reason ? `  -  ${a.reason}` : ''}
                    </p>
                  </div>
                </div>
                <span className="whitespace-nowrap text-xs text-slate-400">
                  {formatDateTime(a.created_at)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-center gap-2 py-8 text-slate-400">
            <Inbox size={28} />
            <p className="text-sm">No activity recorded yet.</p>
          </div>
        )}
      </ChartCard>
    </DashboardLayout>
  )
}