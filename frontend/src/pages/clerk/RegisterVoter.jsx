import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import api, { errMsg } from '../../api/client'
import DashboardLayout from '../../layouts/DashboardLayout'
import StatusBadge from '../../components/StatusBadge'

const input = 'w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600'

function Field({ label, hint, error, children }) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-1">{label}</label>
      {children}
      {hint && !error && <p className="text-xs text-slate-400 mt-1">{hint}</p>}
      {error && <p className="text-xs text-rose-600 mt-1">{error.message}</p>}
    </div>
  )
}

export default function RegisterVoter() {
  const [institutions, setInstitutions] = useState([])
  const [subCounties, setSubCounties] = useState([])
  const [recent, setRecent] = useState([])
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const { register, handleSubmit, reset, formState: { errors } } = useForm()

  // Existing names are only suggestions; the clerk can type anything new.
  const loadSuggestions = () => {
    api.get('/api/clerk/institutions').then((r) => setInstitutions(r.data)).catch(() => {})
    api.get('/api/clerk/sub-counties').then((r) => setSubCounties(r.data)).catch(() => {})
  }
  const loadRecent = () => {
    api.get('/api/clerk/voters', { params: { mine: true, limit: 10 } })
      .then((r) => setRecent(r.data)).catch(() => {})
  }
  useEffect(() => { loadSuggestions(); loadRecent() }, [])

  const onSubmit = async (data) => {
    setBusy(true); setResult(null)
    try {
      const body = {
        full_name: data.full_name.trim(),
        institution_name: data.institution_name.trim(),
        admission_number: data.admission_number.trim(),
        sub_county_name: data.sub_county_name.trim(),
      }
      if (data.national_id?.trim()) body.national_id = data.national_id.trim()
      const res = await api.post('/api/clerk/voters/register', body)
      setResult({ ok: true, message: res.data.message, voter: res.data.voter })
      reset(); loadSuggestions(); loadRecent()
    } catch (e) {
      setResult({ ok: false, message: errMsg(e, 'Registration failed.'), voter: e.response?.data?.voter || null })
    } finally { setBusy(false) }
  }

  const v = result?.voter
  const flagged = v?.verification_status === 'PENDING_REVIEW'
  const tone = !result ? '' : !result.ok ? 'border-amber-200 bg-amber-50 text-amber-800'
    : flagged ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Register Student</h1>
        <p className="text-sm text-slate-500">Type the institution and sub-county exactly as the student gives them.</p>
      </div>

      <div className="max-w-2xl bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Field label="Full name" error={errors.full_name}>
            <input className={input} {...register('full_name', {
              required: 'Full name is required', minLength: { value: 3, message: 'Name is too short' } })} />
          </Field>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Institution" hint="Type it. Pick a suggestion if it already exists." error={errors.institution_name}>
              <input list="inst-list" className={input} placeholder="e.g. Kisii University" {...register('institution_name', {
                required: 'Institution is required', minLength: { value: 2, message: 'Too short' } })} />
              <datalist id="inst-list">{institutions.map((i) => <option key={i.id} value={i.institution_name} />)}</datalist>
            </Field>
            <Field label="Sub-county" hint="Type it. Pick a suggestion if it already exists." error={errors.sub_county_name}>
              <input list="sub-list" className={input} placeholder="e.g. Kitutu Chache" {...register('sub_county_name', {
                required: 'Sub-county is required', minLength: { value: 2, message: 'Too short' } })} />
              <datalist id="sub-list">{subCounties.map((s) => <option key={s.id} value={s.name} />)}</datalist>
            </Field>
          </div>

          <Field label="Admission / registration number" error={errors.admission_number}>
            <input className={input} {...register('admission_number', {
              required: 'Admission number is required', minLength: { value: 2, message: 'Too short' } })} />
          </Field>

          <Field label="National ID (optional, only if authorised)" error={errors.national_id}>
            <input className={input} {...register('national_id', {
              validate: (val) => !val || (val.trim().length >= 5 && val.trim().length <= 20) || 'Must be 5 to 20 characters' })} />
          </Field>

          <button disabled={busy}
                  className="px-6 py-2.5 bg-blue-700 text-white rounded-lg text-sm font-semibold hover:bg-blue-800 disabled:opacity-60">
            {busy ? 'Registering…' : 'Register student'}
          </button>
        </form>
      </div>

      {result && (
        <div className={`max-w-2xl mt-4 rounded-2xl border p-6 ${tone}`}>
          <p className="font-semibold">{result.message}</p>
          {v && (
            <div className="mt-4 grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm text-slate-700 bg-white/70 rounded-xl p-4">
              <p><span className="text-slate-500">Reference: </span><span className="font-mono font-semibold">{v.voter_reference}</span></p>
              <p><span className="text-slate-500">Name: </span>{v.full_name}</p>
              <p><span className="text-slate-500">Institution: </span>{v.institution}</p>
              <p><span className="text-slate-500">Sub-county: </span>{v.sub_county}</p>
              <p><span className="text-slate-500">Admission no.: </span>{v.admission_number}</p>
              <p className="flex items-center gap-2"><span className="text-slate-500">Status: </span><StatusBadge status={v.verification_status} /></p>
            </div>
          )}
          {result.ok && v && !flagged && (
            <p className="mt-3 text-xs">Next: open <b>Search &amp; Issue Ballots</b> to verify this student, then issue the ballots.</p>
          )}
        </div>
      )}

      <div className="mt-8 bg-white rounded-2xl border border-slate-100 shadow-sm">
        <div className="px-6 py-4 border-b border-slate-100">
          <h2 className="font-semibold text-slate-800">Recently registered by you</h2>
          <p className="text-xs text-slate-500">Your last 10 registrations.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Reference</th><th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Institution</th><th className="px-4 py-3">Sub-county</th>
                <th className="px-4 py-3">Admission No.</th><th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((r) => (
                <tr key={r.id} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-mono text-xs">{r.voter_reference}</td>
                  <td className="px-4 py-3 font-medium text-slate-800">{r.full_name}</td>
                  <td className="px-4 py-3 text-slate-600">{r.institution}</td>
                  <td className="px-4 py-3 text-slate-600">{r.sub_county}</td>
                  <td className="px-4 py-3 text-slate-600">{r.admission_number}</td>
                  <td className="px-4 py-3"><StatusBadge status={r.verification_status} /></td>
                </tr>
              ))}
              {recent.length === 0 && (
                <tr><td colSpan="6" className="px-4 py-8 text-center text-slate-400">You haven't registered anyone yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  )
}