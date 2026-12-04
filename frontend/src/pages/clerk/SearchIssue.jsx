import { useCallback, useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import api, { errMsg } from '../../api/client'
import StatusBadge from '../../components/StatusBadge'
import ConfirmDialog from '../../components/ConfirmDialog'
import DashboardLayout from '../../layouts/DashboardLayout'

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'NEW', label: 'To verify' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'BALLOT ISSUED', label: 'Ballot issued' },
  { value: 'PENDING_REVIEW', label: 'Pending review' },
  { value: 'REJECTED', label: 'Rejected' },
]

export default function SearchIssue() {
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(true)
  const [action, setAction] = useState(null)        // { kind: 'issue' | 'approve', voter }
  const [rejectFor, setRejectFor] = useState(null)
  const [reason, setReason] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async (keepFeedback = false) => {
    setLoading(true)
    try {
      const params = { limit: 200 }
      if (q.trim()) params.q = q.trim()
      if (status) params.status = status
      const res = await api.get('/api/clerk/voters', { params })
      setResults(res.data)
      if (!keepFeedback) setFeedback(null)
    } catch (e) { setFeedback({ ok: false, text: errMsg(e, 'Could not load students.') }) }
    finally { setLoading(false) }
  }, [q, status])

  // load on open and whenever the status filter changes
  useEffect(() => { load() }, [status]) // eslint-disable-line react-hooks/exhaustive-deps

  const execute = async () => {
    setBusy(true)
    try {
      const res = action.kind === 'issue'
        ? await api.post('/api/clerk/ballots/issue', { voter_id: action.voter.id })
        : await api.post(`/api/clerk/voters/${action.voter.id}/verify`, { decision: 'APPROVED' })
      setFeedback({ ok: true, text: res.data.message })
      await load(true)
    } catch (e) { setFeedback({ ok: false, text: errMsg(e, 'Action failed.') }) }
    finally { setBusy(false); setAction(null) }
  }

  const reject = async () => {
    setBusy(true)
    try {
      const res = await api.post(`/api/clerk/voters/${rejectFor.id}/verify`, { decision: 'REJECTED', reason })
      setFeedback({ ok: true, text: res.data.message })
      setRejectFor(null); setReason('')
      await load(true)
    } catch (e) { setFeedback({ ok: false, text: errMsg(e, 'Could not reject voter.') }); setRejectFor(null) }
    finally { setBusy(false) }
  }

  const dialogText = action && (action.kind === 'issue'
    ? { title: 'Issue Physical Ballot Papers', confirm: 'Issue Ballots',
        message: `Confirm ballot issuance to ${action.voter.full_name} (${action.voter.voter_reference})? All active ballot categories will be recorded as issued. This cannot be repeated without supervisor authorisation.` }
    : { title: 'Approve Voter', confirm: 'Approve',
        message: `Confirm that you have verified ${action.voter.full_name} (${action.voter.admission_number}) at the desk and approve them to receive ballots?` })

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Search & Issue Ballots</h1>
        <p className="text-sm text-slate-500">All registered students. Verify a student, then issue their ballot papers.</p>
      </div>

      <div className="flex gap-2 mb-3 max-w-xl">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-3 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && load()}
                 placeholder="Name, admission number or reference…"
                 className="w-full pl-9 pr-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600" />
        </div>
        <button onClick={() => load()} className="px-5 py-2.5 bg-blue-700 text-white rounded-lg text-sm font-semibold hover:bg-blue-800">Search</button>
        {q && (
          <button onClick={() => { setQ(''); setTimeout(() => load(), 0) }}
                  className="px-4 py-2.5 border border-slate-300 rounded-lg text-sm text-slate-600 hover:bg-slate-50">Clear</button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        {FILTERS.map((f) => (
          <button key={f.value} onClick={() => setStatus(f.value)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${status === f.value ? 'bg-blue-700 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
            {f.label}
          </button>
        ))}
        <span className="ml-auto text-xs text-slate-400 self-center">{loading ? 'Loading…' : `${results.length} student${results.length === 1 ? '' : 's'}`}</span>
      </div>

      {feedback && (
        <div className={`mb-4 max-w-xl rounded-lg px-4 py-3 text-sm font-medium ${feedback.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
          {feedback.text}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Reference</th><th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Institution</th><th className="px-4 py-3">Sub-county</th>
              <th className="px-4 py-3">Admission No.</th><th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {results.map((v) => (
              <tr key={v.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                <td className="px-4 py-3 font-mono text-xs">{v.voter_reference}</td>
                <td className="px-4 py-3 font-medium text-slate-800">{v.full_name}</td>
                <td className="px-4 py-3 text-slate-600">{v.institution}</td>
                <td className="px-4 py-3 text-slate-600">{v.sub_county}</td>
                <td className="px-4 py-3 text-slate-600">{v.admission_number}</td>
                <td className="px-4 py-3"><StatusBadge status={v.verification_status} /></td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-2">
                    {v.verification_status === 'NEW' && (<>
                      <button onClick={() => setAction({ kind: 'approve', voter: v })}
                              className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700">Approve</button>
                      <button onClick={() => { setRejectFor(v); setReason('') }}
                              className="px-3 py-1.5 bg-white border border-rose-300 text-rose-700 rounded-lg text-xs font-semibold hover:bg-rose-50">Reject</button>
                    </>)}
                    {v.verification_status === 'APPROVED' && !v.ballot_issued && (
                      <button onClick={() => setAction({ kind: 'issue', voter: v })}
                              className="px-3 py-1.5 bg-blue-700 text-white rounded-lg text-xs font-semibold hover:bg-blue-800">Issue Ballots</button>
                    )}
                    {v.verification_status === 'PENDING_REVIEW' && <span className="text-xs text-amber-700">With supervisor</span>}
                    {(v.ballot_issued || v.verification_status === 'BALLOT ISSUED') && <span className="text-xs text-slate-400">Issued</span>}
                  </div>
                </td>
              </tr>
            ))}
            {!loading && results.length === 0 && (
              <tr><td colSpan="7" className="px-4 py-10 text-center text-slate-400">
                {q || status ? 'No students match your search or filter.' : 'No students registered yet.'}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      <ConfirmDialog open={!!action} busy={busy}
                     title={dialogText?.title || ''} message={dialogText?.message || ''}
                     confirmText={dialogText?.confirm || 'Confirm'}
                     onConfirm={execute} onCancel={() => setAction(null)} />

      {rejectFor && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-xl">
            <h3 className="font-bold text-slate-900">Reject voter</h3>
            <p className="text-sm text-slate-500 mb-3">{rejectFor.full_name} ({rejectFor.admission_number})</p>
            <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)}
                      placeholder="Reason for rejection (min 5 characters)"
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/30" />
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setRejectFor(null)} className="px-4 py-2 border border-slate-300 rounded-lg text-sm">Cancel</button>
              <button onClick={reject} disabled={busy || reason.trim().length < 5}
                      className="px-4 py-2 bg-rose-600 text-white rounded-lg text-sm font-semibold disabled:opacity-50">Reject voter</button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}