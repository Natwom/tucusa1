import { useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import api, { errMsg } from '../../api/client'
import StatusBadge from '../../components/StatusBadge'
import DashboardLayout from '../../layouts/DashboardLayout'

const same = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase()

function Compare({ label, mine, other, tone }) {
  const diff = !same(mine, other)
  return (
    <tr className="border-t border-slate-100 text-sm">
      <td className="py-2 pr-3 text-xs text-slate-500">{label}</td>
      <td className="py-2 pr-3 text-slate-800">{mine}</td>
      <td className={`py-2 ${diff ? `font-semibold ${tone}` : 'text-slate-800'}`}>{other}</td>
    </tr>
  )
}

export default function ReviewQueue() {
  const [voters, setVoters] = useState([])
  const [loading, setLoading] = useState(true)
  const [target, setTarget] = useState(null)
  const [decision, setDecision] = useState(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [modalError, setModalError] = useState('')
  const [toast, setToast] = useState(null)

  const flash = (ok, text) => { setToast({ ok, text }); setTimeout(() => setToast(null), 3500) }

  const load = async () => {
    try { setVoters((await api.get('/api/supervisor/review-queue')).data) }
    catch (e) { flash(false, errMsg(e, 'Could not load the review queue.')) }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])

  const open = (v, d) => { setTarget(v); setDecision(d); setReason(''); setModalError('') }
  const close = () => { setTarget(null); setDecision(null) }

  const submit = async () => {
    setBusy(true); setModalError('')
    try {
      const res = await api.post(`/api/supervisor/review/${target.id}`, { decision, reason: reason.trim() || null })
      flash(true, res.data.message)
      close(); await load()
    } catch (e) { setModalError(errMsg(e, 'Action failed.')) }
    finally { setBusy(false) }
  }

  const rejecting = decision === 'REJECTED'
  const other = target?.conflict_with
  const twinActive = !!other && other.verification_status !== 'REJECTED'
  const needsNote = rejecting || (decision === 'APPROVED' && twinActive)

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Review Queue</h1>
        <p className="text-sm text-slate-500">
          Registrations whose National ID is already linked to another student. Only you can decide these.
        </p>
      </div>

      {toast && (
        <div className={`mb-4 rounded-lg px-4 py-2.5 text-sm font-medium ${toast.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>{toast.text}</div>
      )}

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Reference</th><th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Institution</th><th className="px-4 py-3">Admission No.</th>
              <th className="px-4 py-3">Why flagged</th><th className="px-4 py-3">Registered by</th>
              <th className="px-4 py-3 text-right">Decision</th>
            </tr>
          </thead>
          <tbody>
            {voters.map((v) => (
              <tr key={v.id} className="border-t border-slate-100 hover:bg-slate-50/60 align-top">
                <td className="px-4 py-3 font-mono text-xs">{v.voter_reference}</td>
                <td className="px-4 py-3 font-medium text-slate-800">{v.full_name}</td>
                <td className="px-4 py-3 text-slate-600">{v.institution}</td>
                <td className="px-4 py-3 text-slate-600">{v.admission_number}</td>
                <td className="px-4 py-3 text-xs text-amber-800 max-w-xs">
                  {v.conflict_reason || 'Conflicting identity reference'}
                </td>
                <td className="px-4 py-3 text-slate-500">{v.registered_by}</td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-2">
                    <button onClick={() => open(v, 'APPROVED')} className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700">Approve</button>
                    <button onClick={() => open(v, 'REJECTED')} className="px-3 py-1.5 bg-rose-600 text-white rounded-lg text-xs font-semibold hover:bg-rose-700">Reject</button>
                  </div>
                </td>
              </tr>
            ))}
            {!loading && voters.length === 0 && (
              <tr><td colSpan="7" className="px-4 py-12 text-center text-slate-400">The queue is empty. Nothing needs your review.</td></tr>
            )}
            {loading && <tr><td colSpan="7" className="px-4 py-12 text-center text-slate-400">Loading…</td></tr>}
          </tbody>
        </table>
      </div>

      {target && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl p-6 w-full max-w-xl shadow-xl">
            <h3 className="font-bold text-slate-900">{rejecting ? 'Reject' : 'Approve'} voter registration</h3>
            <p className="text-sm text-slate-500 mb-4">{target.full_name} · {target.voter_reference}</p>

            {other ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 mb-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-amber-900 mb-2">
                  <AlertTriangle size={15} /> Same National ID as another student
                </p>
                <table className="w-full">
                  <thead>
                    <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                      <th className="pb-1 w-28"></th><th className="pb-1">This registration</th>
                      <th className="pb-1">Existing record <span className="normal-case">({other.voter_reference})</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    <Compare label="Name" mine={target.full_name} other={other.full_name} tone="text-rose-700" />
                    <Compare label="Institution" mine={target.institution} other={other.institution} tone="text-rose-700" />
                    <Compare label="Admission no." mine={target.admission_number} other={other.admission_number} tone="text-rose-700" />
                  </tbody>
                </table>
                <p className="text-xs text-slate-600 mt-3 flex items-center gap-2">
                  Existing record status: <StatusBadge status={other.verification_status} />
                </p>
              </div>
            ) : (
              <p className="text-sm text-slate-600 bg-slate-50 rounded-lg px-3 py-2 mb-4">
                {target.conflict_reason || 'Flagged for a conflicting identity reference.'}
              </p>
            )}

            <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)}
                      placeholder={needsNote ? 'Reason (required, min 5 characters)' : 'Note (optional)'}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/30" />
            {decision === 'APPROVED' && twinActive && (
              <p className="text-xs text-amber-700 mt-1">The existing record is still active, so approving needs a documented reason.</p>
            )}
            {modalError && <p className="text-xs text-rose-600 mt-2">{modalError}</p>}
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={close} className="px-4 py-2 border border-slate-300 rounded-lg text-sm">Cancel</button>
              <button onClick={submit} disabled={busy || (needsNote && reason.trim().length < 5)}
                      className={`px-4 py-2 text-white rounded-lg text-sm font-semibold disabled:opacity-50 ${rejecting ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}>
                {busy ? 'Saving…' : rejecting ? 'Reject voter' : 'Approve voter'}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}