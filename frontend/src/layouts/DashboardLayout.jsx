import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  LogOut, Vote, LayoutDashboard, Users, Settings, ScrollText, FileText,
  ClipboardCheck, UserPlus, Search, Activity, GraduationCap,
} from 'lucide-react'

const MENUS = {
  SUPER_ADMIN: [
    ['Dashboard', '/admin', LayoutDashboard],
    ['Registered Voters', '/admin/voters', GraduationCap],
    ['User Management', '/admin/users', Users],
    ['Election Settings', '/admin/settings', Settings],
    ['Audit Logs', '/admin/audit', ScrollText],
    ['Reports', '/reports', FileText],
  ],
  ELECTION_SUPERVISOR: [
    ['Dashboard', '/supervisor', LayoutDashboard],
    ['Review Queue', '/supervisor/review', ClipboardCheck],
    ['Registered Voters', '/supervisor/voters', GraduationCap],
    ['Reports', '/reports', FileText],
  ],
  CLERK: [
    ['Dashboard', '/clerk', LayoutDashboard],
    ['Register Student', '/clerk/register', UserPlus],
    ['Search & Issue Ballots', '/clerk/search', Search],
    ['My Activity', '/clerk/activity', Activity],
  ],
}

const ROLE_LABEL = { SUPER_ADMIN: 'Administrator', ELECTION_SUPERVISOR: 'Election Supervisor', CLERK: 'Clerk' }

export default function DashboardLayout({ children }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  const initials = (user.full_name || '?').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()

  return (
    <div className="min-h-screen flex bg-slate-50">
      <aside className="w-64 shrink-0 bg-slate-900 text-white flex flex-col sticky top-0 h-screen">
        <div className="p-5 flex items-center gap-3 border-b border-slate-800">
          <span className="w-9 h-9 rounded-lg bg-blue-600 grid place-items-center"><Vote className="w-5 h-5" /></span>
          <div>
            <p className="font-bold leading-tight">TUCUSA</p>
            <p className="text-[11px] text-slate-400 leading-tight">Voter verification</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {MENUS[user.role].map(([label, path, Icon]) => (
            <NavLink key={path} to={path} end={path.split('/').length <= 2}
                     className={({ isActive }) =>
                       `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition ${
                         isActive ? 'bg-blue-600 text-white shadow' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}>
              <Icon className="w-4 h-4" /> {label}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-800">
          <div className="flex items-center gap-3 mb-3">
            <span className="w-9 h-9 rounded-full bg-slate-700 grid place-items-center text-xs font-bold">{initials}</span>
            <div className="min-w-0">
              <p className="text-sm font-medium truncate">{user.full_name}</p>
              <p className="text-xs text-slate-400">{ROLE_LABEL[user.role] || user.role.replace(/_/g, ' ')}</p>
            </div>
          </div>
          <button onClick={handleLogout}
                  className="flex items-center gap-2 text-sm text-slate-300 hover:text-white">
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </aside>
      <main className="flex-1 min-w-0 p-6 lg:p-8 overflow-auto">{children}</main>
    </div>
  )
}