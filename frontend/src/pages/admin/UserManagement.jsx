import { useEffect, useMemo, useState } from 'react'
import { Search, UserPlus, KeyRound, Power } from 'lucide-react'
import api, { errMsg } from '../../api/client'
import DashboardLayout from '../../layouts/DashboardLayout'

const ROLES = [
  { value: 'CLERK', label: 'Clerk' },
  { value: 'ELECTION_SUPERVISOR', label: 'Supervisor' },
  { value: 'SUPER_ADMIN', label: 'Administrator' },
]
const ROLE_LABEL = Object.fromEntries(ROLES.map((r) => [r.value, r.label]))
const ROLE_STYLE = {
  CLERK: 'bg-blue-100 text-blue-800',
  ELECTION_SUPERVISOR: 'bg-sky-100 text-sky-800',
  SUPER_ADMIN: 'bg-violet-100 text-violet-800',
}
const EMPTY = { full_name: '', username: '', email: '', password: '', role: 'CLERK' }
const input = 'w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600'

export default function UserManagement() {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [form, setForm] = useState(EMPTY)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [resetFor, setResetFor] = useState(null)
  const [newPw, setNewPw] = useState('')
  const [resetError, setResetError] = useState('')

  const flash = (ok, text) => { setToast({ ok, text }); setTimeout(() => setToast(null), 3500) }

  const load = async () => {
    try { setUsers((await api.get('/api/admin/users')).data); setLoadError('') }
    catch (e) { setLoadError(errMsg(e, 'Could not load users.')) }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])

  const counts = useMemo(() => {
    const c = { ALL: users.length }
    users.forEach((u) => { c[u.role] = (c[u.role] || 0) + 1 })
    return c
  }, [users])

  const filtered = users.filter((u) =>
    (roleFilter === 'ALL' || u.role === roleFilter) &&
    `${u.full_name} ${u.username} ${u.email || ''}`.toLowerCase().includes(search.toLowerCase()))

  const create = async (e) => {
    e.preventDefault(); setFormError(''); setSaving(true)
    try {
      const body = { ...form, email: form.email.trim() || null }
      await api.post('/api/admin/users', body)
      setForm(EMPTY); flash(true, `${ROLE_LABEL[form.role]} account created.`)
      await load()
    } catch (err) { setFormError(errMsg(err, 'Failed to create user.')) }
    finally { setSaving(false) }
  }

  const toggle = async (u) => {
    try { await api.post(`/api/admin/users/${u.id}/toggle-active`); await load() }
    catch (err) { flash(false, errMsg(err, 'Could not update user.')) }
  }

  const reset = async () => {
    setResetError('')
    try {
      await api.post(`/api/admin/users/${resetFor.id}/reset-password`, { new_password: newPw })
      flash(true, `Password reset for ${resetFor.username}.`)
      setResetFor(null); setNewPw('')
    } catch (err) { setResetError(errMsg(err, 'Could not reset password.')) }
  }

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">User Management</h1>
        <p className="text-sm text-slate-500">Create clerks, supervisors and administrators, and control their access.</p>
      </div>

      {toast && (
        <div className={`mb-4 rounded-lg px-4 py-2.5 text-sm font-medium ${toast.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
          {toast.text}
        </div>
      )}

      <form onSubmit={create} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 mb-6">
        <h2 className="flex items-center gap-2 font-semibold text-slate-800 mb-4"><UserPlus size={18} /> Add a user</h2>
        <div className="grid md:grid-cols-6 gap-3">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Full name</label>
            <input className={input} required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Username</label>
            <input className={input} required minLength={3} value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Email (optional)</label>
            <input type="email" className={input} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Password (min 8)</label>
            <input type="password" className={input} required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Role</label>
            <select className={input} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
        </div>
        {formError && <p className="mt-3 text-sm text-rose-600">{formError}</p>}
        <button disabled={saving} className="mt-4 px-5 py-2 bg-blue-700 text-white rounded-lg text-sm font-semibold hover:bg-blue-800 disabled:opacity-60">
          {saving ? 'Creating…' : 'Create user'}
        </button>
      </form>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm">
        <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100">
          <div className="flex flex-wrap gap-2">
            {[{ value: 'ALL', label: 'All' }, ...ROLES].map((r) => (
              <button key={r.value} onClick={() => setRoleFilter(r.value)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${roleFilter === r.value ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                {r.label} <span className="opacity-70">{counts[r.value] || 0}</span>
              </button>
            ))}
          </div>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search users…"
                   className="pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm w-64 focus:outline-none focus:ring-2 focus:ring-blue-600/30" />
          </div>
        </div>

        {loadError && <p className="m-4 rounded-lg bg-rose-50 text-rose-800 text-sm px-4 py-3">{loadError}</p>}

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">User</th><th className="px-4 py-3">Username</th>
                <th className="px-4 py-3">Role</th><th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th><th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-full bg-blue-100 text-blue-800 grid place-items-center text-xs font-bold">
                        {u.full_name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()}
                      </span>
                      <div>
                        <p className="font-medium text-slate-800">{u.full_name}</p>
                        {u.email && <p className="text-xs text-slate-400">{u.email}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{u.username}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${ROLE_STYLE[u.role] || 'bg-slate-100 text-slate-700'}`}>
                      {ROLE_LABEL[u.role] || u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${u.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>
                      {u.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400">{u.created_at ? new Date(u.created_at).toLocaleDateString() : ''}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-3">
                      <button onClick={() => toggle(u)} className="flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline">
                        <Power size={13} /> {u.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                      <button onClick={() => { setResetFor(u); setNewPw(''); setResetError('') }}
                              className="flex items-center gap-1 text-xs font-medium text-amber-700 hover:underline">
                        <KeyRound size={13} /> Reset password
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && filtered.length === 0 && (
                <tr><td colSpan="6" className="px-4 py-10 text-center text-slate-400">No users match.</td></tr>
              )}
              {loading && <tr><td colSpan="6" className="px-4 py-10 text-center text-slate-400">Loading…</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {resetFor && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-xl">
            <h3 className="font-bold text-slate-900">Reset password</h3>
            <p className="text-sm text-slate-500 mb-4">for {resetFor.full_name} ({resetFor.username})</p>
            <input type="password" placeholder="New password (min 8 characters)" className={`${input} mb-2`}
                   value={newPw} onChange={(e) => setNewPw(e.target.value)} />
            {resetError && <p className="text-xs text-rose-600 mb-2">{resetError}</p>}
            <div className="flex justify-end gap-2 mt-3">
              <button onClick={() => setResetFor(null)} className="px-4 py-2 border border-slate-300 rounded-lg text-sm">Cancel</button>
              <button onClick={reset} disabled={newPw.length < 8}
                      className="px-4 py-2 bg-blue-700 text-white rounded-lg text-sm disabled:opacity-50">Reset</button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}