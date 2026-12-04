import { useCallback, useEffect, useState } from 'react'
import { Search, Download, RotateCcw } from 'lucide-react'
import api, { errMsg } from '../api/client'
import { useAuth } from '../context/AuthContext'
import StatusBadge from '../components/StatusBadge'
import DashboardLayout from '../layouts/DashboardLayout'

const PAGE = 25
const FILTERS = [
  ['', 'All'], ['NEW', 'To verify'], ['PENDING_REVIEW', 'Pending review'],
  ['APPROVED', 'Approved'], ['BALLOT ISSUED', 'Ballot issued'], ['REJECTED', 'Rejected'],
]
const select = 'border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600'

export default function VotersPage() {
  const { user } = useAuth()
  const canReissue = user.role === 'ELECTION_SUPERVISOR'

  const [qInput, setQInput] = useState('')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [instId, setInstId] = useState('')
  const [subId, setSubId] = useState('')
  const [page, setPage] = useState(0)
  const [data, setData] = useState({ total: 0, counts: {}, items: [] })
  const [institutions, setInstitutions] = useState([])
  const [subCounties, setSubCounties] = useState([])
  const [loading, setLoading] = useState(true)
  const [feedback, setFeedback] = useState(null)
  const [reissueFor, setReissueFor] = useState(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.get('/api/admin/institutions').then((r) => setInstitutions(r.data)).catch(() => {})
    api.get('/api/admin/sub-counties').then((r) => setSubCounties(r.data)).catch(() => {})
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = { limit: PAGE, offset: page * PAGE }
      if (q) params.q = q
      if (status) params.status = status
      if (instId) params.institution_id = instId
      if (subId) params.sub_county_id = subId
      setData((await api.get('/api/voters', { params })).data)
    } catch (e) { setFeedback({ ok: false, text: errMsg(e, 'Could not load voters.') }) }
    finally { setLoading(false) }
  }, [q, status, instId, subId, page])
  useEffect(() => { load() }, [load])

  const pick = (setter) => (value) => { setter(value); setPage(0) }
  const runSearch = () => { setQ(qInput.trim()); setPage(0) }
  const reset = () => { setQInput(''); setQ(''); setStatus(''); setInstId(''); setSubId(''); setPage(0) }

  const exportFile = async (fmt) => {
    try {
      const res = await api.get('/api/reports/voters', {
        params: { format: fmt, ...(status ? { status } : {}) }, responseType: 'blob' })
      const url = URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement('a')
      a.href = url; a.download = `voters.${fmt}`; a.click()
      URL.revokeObjectURL(url)
    } catch (e) { setFeedback({ ok: false, text: 'Export failed. Please try again.' }) }
  }

  const reissue = async () => {
    setBusy(true)
    try {
      const res = await api.post('/api/supervisor/ballots/reissue', { voter_id: reissueFor.id, reason: reason.trim() })
      setFeedback({ ok: true, text: res.data.message })
      setReissueFor(null); setReason('')
      await load()
    } catch (e) { setFeedback({ ok: false, text: errMsg(e, 'Could not reissue ballot.') }); setReissueFor(null) }
    finally { setBusy(false) }
  }

  const all = Object.values(data.counts).reduce((a, b) => a + b, 0)
  const pages = Math.max(1, Math.ceil(data.total / PAGE))
  const from = data.total === 0 ? 0 : page * PAGE + 1
  const to = Math.min(data.total, (page + 1) * PAGE)

  return (
    <DashboardLayout>
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Registered Voters</h1>
          <p className="text-sm text-slate-500">Every student registered by the clerks, with status and who registered them.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => exportFile('xlsx')} className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50">
            <Download size={15} /> Excel
          </button>
          <button onClick={() => exportFile('pdf')} className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50">
            <Download size={15} /> PDF
          </button>
        </div>
      </div>

      {feedback && (
        <div className={`mb-4 rounded-lg px-4 py-3 text-sm font-medium ${feedback.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
          {feedback.text}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4 mb-4">
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
            <input value={qInput} onChange={(e) => setQInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && runSearch()}
                   placeholder="Name, admission number or reference…"
                   className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600" />
          </div>
          <select className={select} value={instId} onChange={(e) => pick(setInstId)(e.target.value)}>
            <option value="">All institutions</option>
            {institutions.map((i) => <option key={i.id} value={i.id}>{i.institution_name}</option>)}
          </select>
          <select className={select} value={subId} onChange={(e) => pick(setSubId)(e.target.value)}>
            <option value="">All sub-counties</option>
            {subCounties.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button onClick={runSearch} className="px-5 py-2 bg-blue-700 text-white rounded-lg text-sm font-semibold hover:bg-blue-800">Search</button>
          <button onClick={reset} className="px-4 py-2 border border-slate-300 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Reset</button>
        </div>

        <div className="flex flex-wrap gap-2 mt-4">
          {FILTERS.map(([value, label]) => (
            <button key={value} onClick={() => pick(setStatus)(value)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${status === value ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
              {label} <span className="opacity-70">{value === '' ? all : data.counts[value] || 0}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Reference</th><th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Institution</th><th className="px-4 py-3">Sub-county</th>
              <th className="px-4 py-3">Admission No.</th><th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Registered by</th><th className="px-4 py-3">Date</th>
              {canReissue && <th className="px-4 py-3 text-right">Action</th>}
            </tr>
          </thead>
          <tbody>
            {data.items.map((v) => (
              <tr key={v.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                <td className="px-4 py-3 font-mono text-xs">{v.voter_reference}</td>
                <td className="px-4 py-3 font-medium text-slate-800">{v.full_name}</td>
                <td className="px-4 py-3 text-slate-600">{v.institution}</td>
                <td className="px-4 py-3 text-slate-600">{v.sub_county}</td>
                <td className="px-4 py-3 text-slate-600">{v.admission_number}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={v.verification_status} />
                    {v.registration_status === 'FLAGGED' && <StatusBadge status="FLAGGED" />}
                  </div>
                </td>
                <td className="px-4 py-3 text-slate-500">{v.registered_by}</td>
                <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">
                  {v.created_at ? new Date(v.created_at).toLocaleDateString() : ''}
                </td>
                {canReissue && (
                  <td className="px-4 py-3 text-right">
                    {v.ballot_issued && (
                      <button onClick={() => { setReissueFor(v); setReason('') }}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:underline">
                        <RotateCcw size={13} /> Reissue
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
            {!loading && data.items.length === 0 && (
              <tr><td colSpan={canReissue ? 9 : 8} className="px-4 py-12 text-center text-slate-400">
                {q || status || instId || subId ? 'No voters match your filters.' : 'No students have been registered yet.'}
              </td></tr>
            )}
            {loading && <tr><td colSpan={canReissue ? 9 : 8} className="px-4 py-12 text-center text-slate-400">Loading…</td></tr>}
          </tbody>
        </table>

        <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-sm text-slate-500">
          <span>{from}–{to} of {data.total}</span>
          <div className="flex items-center gap-2">
            <button disabled={page === 0} onClick={() => setPage(page - 1)}
                    className="px-3 py-1.5 border border-slate-300 rounded-lg disabled:opacity-40 hover:bg-slate-50">Previous</button>
            <span className="text-xs">Page {page + 1} of {pages}</span>
            <button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}
                    className="px-3 py-1.5 border border-slate-300 rounded-lg disabled:opacity-40 hover:bg-slate-50">Next</button>
          </div>
        </div>
      </div>

      {reissueFor && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-xl">
            <h3 className="font-bold text-slate-900">Reissue ballot</h3>
            <p className="text-sm text-slate-500 mb-3">
              {reissueFor.full_name} ({reissueFor.voter_reference}). The old issuance will be voided and a new one recorded.
            </p>
            <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)}
                      placeholder="Documented reason, e.g. ballot spoiled (min 5 characters)"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/30" />
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setReissueFor(null)} className="px-4 py-2 border border-slate-300 rounded-lg text-sm">Cancel</button>
              <button onClick={reissue} disabled={busy || reason.trim().length < 5}
                      className="px-4 py-2 bg-amber-600 text-white rounded-lg text-sm font-semibold disabled:opacity-50">
                {busy ? 'Working…' : 'Reissue ballot'}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}