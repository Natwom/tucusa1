import { useCallback, useEffect, useState } from 'react'
import api, { errMsg } from '../../api/client'
import DashboardLayout from '../../layouts/DashboardLayout'

const input = 'w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600'
const STATUS_HINT = {
  SETUP: 'Preparing. Clerks can register and verify students, but ballots cannot be issued yet.',
  ACTIVE: 'Voting is open. Clerks can issue ballots for all active ballot categories.',
  CLOSED: 'Voting is closed. No further ballots can be issued.',
}
const STATUS_PILL = {
  SETUP: 'bg-slate-100 text-slate-700', ACTIVE: 'bg-emerald-100 text-emerald-800', CLOSED: 'bg-rose-100 text-rose-800',
}

export default function ElectionSettings() {
  const [election, setElection] = useState({ election_name: '', election_date: '', election_status: 'SETUP' })
  const [saved, setSaved] = useState(false)
  const [institutions, setInstitutions] = useState([])
  const [subCounties, setSubCounties] = useState([])
  const [positions, setPositions] = useState([])
  const [posName, setPosName] = useState('')
  const [toast, setToast] = useState(null)

  const flash = (ok, text) => { setToast({ ok, text }); setTimeout(() => setToast(null), 3500) }

  const refresh = useCallback(async () => {
    try {
      const [e, i, s, p] = await Promise.all([
        api.get('/api/admin/election'), api.get('/api/admin/institutions'),
        api.get('/api/admin/sub-counties'), api.get('/api/admin/positions'),
      ])
      if (e.data?.id) {
        setSaved(true)
        setElection({
          election_name: e.data.election_name,
          election_date: e.data.election_date ? e.data.election_date.slice(0, 16) : '',
          election_status: e.data.election_status,
        })
      }
      setInstitutions(i.data); setSubCounties(s.data); setPositions(p.data)
    } catch (err) { flash(false, errMsg(err, 'Could not load settings.')) }
  }, [])
  useEffect(() => { refresh() }, [refresh])

  const saveElection = async (e) => {
    e.preventDefault()
    try {
      await api.put('/api/admin/election', {
        election_name: election.election_name,
        election_date: election.election_date || null,
        election_status: election.election_status,
      })
      flash(true, 'Election settings saved.'); await refresh()
    } catch (err) { flash(false, errMsg(err, 'Could not save settings.')) }
  }

  const addPos = async () => {
    if (!posName.trim()) return
    try { await api.post('/api/admin/positions', { position_name: posName }); setPosName(''); await refresh() }
    catch (err) { flash(false, errMsg(err, 'Could not add position.')) }
  }
  const togglePos = async (id) => {
    try { await api.post(`/api/admin/positions/${id}/toggle-active`); await refresh() }
    catch (err) { flash(false, errMsg(err, 'Could not update position.')) }
  }
  const toggleInst = async (id) => {
    try { await api.post(`/api/admin/institutions/${id}/toggle-active`); await refresh() }
    catch (err) { flash(false, errMsg(err, 'Could not update institution.')) }
  }

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Election Settings</h1>
        <p className="text-sm text-slate-500">Configure the election and the ballot categories issued to each voter.</p>
      </div>

      {toast && (
        <div className={`mb-4 rounded-lg px-4 py-2.5 text-sm font-medium ${toast.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
          {toast.text}
        </div>
      )}

      <form onSubmit={saveElection} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 mb-6">
        <div className="grid md:grid-cols-4 gap-3">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Election name</label>
            <input className={input} required value={election.election_name}
                   onChange={(e) => setElection({ ...election, election_name: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Date & time</label>
            <input type="datetime-local" className={input} value={election.election_date}
                   onChange={(e) => setElection({ ...election, election_date: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
            <select className={input} value={election.election_status}
                    onChange={(e) => setElection({ ...election, election_status: e.target.value })}>
              <option>SETUP</option><option>ACTIVE</option><option>CLOSED</option>
            </select>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between flex-wrap gap-3">
          <p className="text-sm text-slate-500 flex items-center gap-2">
            <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${STATUS_PILL[election.election_status]}`}>{election.election_status}</span>
            {STATUS_HINT[election.election_status]}
          </p>
          <button className="px-5 py-2 bg-blue-700 text-white rounded-lg text-sm font-semibold hover:bg-blue-800">Save settings</button>
        </div>
      </form>

      <div className="grid lg:grid-cols-3 gap-6">
        <section className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-slate-800">Ballot categories</h2>
            <span className="text-xs bg-slate-100 text-slate-600 rounded-full px-2 py-0.5">{positions.length}</span>
          </div>
          {!saved && <p className="text-xs text-amber-600 mb-3">Save the election settings first, then add categories.</p>}
          <ul className="text-sm mb-4 max-h-64 overflow-y-auto divide-y divide-slate-100">
            {positions.map((p) => (
              <li key={p.id} className="py-2 flex items-center justify-between gap-2">
                <span className={p.is_active ? 'text-slate-800' : 'text-slate-400 line-through'}>{p.position_name}</span>
                <button onClick={() => togglePos(p.id)}
                        className={`text-xs font-semibold px-2.5 py-1 rounded-full ${p.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>
                  {p.is_active ? 'Active' : 'Disabled'}
                </button>
              </li>
            ))}
            {positions.length === 0 && <li className="py-2 text-slate-400">None configured.</li>}
          </ul>
          <div className="flex gap-2">
            <input className={input} placeholder="e.g. President" value={posName}
                   onChange={(e) => setPosName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addPos()} />
            <button type="button" onClick={addPos} disabled={!saved}
                    className="px-4 py-2 bg-slate-800 text-white rounded-lg text-sm hover:bg-slate-900 disabled:opacity-50">Add</button>
          </div>
        </section>

        <section className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          <div className="flex items-center justify-between mb-1">
            <h2 className="font-semibold text-slate-800">Institutions</h2>
            <span className="text-xs bg-slate-100 text-slate-600 rounded-full px-2 py-0.5">{institutions.length}</span>
          </div>
          <p className="text-xs text-slate-500 mb-3">Added automatically when clerks type them. Disable one to block new registrations for it.</p>
          <ul className="text-sm max-h-64 overflow-y-auto divide-y divide-slate-100">
            {institutions.map((i) => (
              <li key={i.id} className="py-2 flex items-center justify-between gap-2">
                <span className={i.is_active ? 'text-slate-800' : 'text-slate-400 line-through'}>
                  {i.institution_name} <span className="text-xs text-slate-400">{i.institution_code}</span>
                </span>
                <button onClick={() => toggleInst(i.id)}
                        className={`text-xs font-semibold px-2.5 py-1 rounded-full ${i.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>
                  {i.is_active ? 'Active' : 'Disabled'}
                </button>
              </li>
            ))}
            {institutions.length === 0 && <li className="py-2 text-slate-400">None yet. They appear as clerks register students.</li>}
          </ul>
        </section>

        <section className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          <div className="flex items-center justify-between mb-1">
            <h2 className="font-semibold text-slate-800">Sub-counties</h2>
            <span className="text-xs bg-slate-100 text-slate-600 rounded-full px-2 py-0.5">{subCounties.length}</span>
          </div>
          <p className="text-xs text-slate-500 mb-3">Collected from what clerks type during registration.</p>
          <div className="flex flex-wrap gap-2 max-h-64 overflow-y-auto">
            {subCounties.map((s) => (
              <span key={s.id} className="px-3 py-1 rounded-full bg-blue-50 text-blue-800 text-xs font-medium">{s.name}</span>
            ))}
            {subCounties.length === 0 && <p className="text-sm text-slate-400">None yet.</p>}
          </div>
        </section>
      </div>
    </DashboardLayout>
  )
}