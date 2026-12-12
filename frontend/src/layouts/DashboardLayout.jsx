import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Logo, Watermark } from '../components/Logo'
import {
  LogOut, LayoutDashboard, Users, Settings, ScrollText, FileText,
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
    <div className="min-h-screen flex page-bg">
      {/* Sidebar */}
      <aside className="relative z-20 w-64 shrink-0 bg-gradient-to-b from-brand-950 via-brand-900 to-slate-950 text-white flex flex-col sticky top-0 h-screen shadow-xl">
        <div className="p-5 flex items-center gap-3 border-b border-white/10">
          <Logo size={44} className="ring-2 ring-white/20" />
          <div>
            <p className="font-bold tracking-wide leading-tight">TUCUSA</p>
            <p className="text-[11px] text-brand-200 leading-tight">Voter verification</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {MENUS[user.role].map(([label, path, Icon]) => (
            <NavLink key={path} to={path} end={path.split('/').length <= 2}
                     className={({ isActive }) =>
                       `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition ${
                         isActive
                           ? 'bg-brand-600 text-white shadow-md shadow-brand-950/40'
                           : 'text-brand-100/80 hover:bg-white/10 hover:text-white'}`}>
              <Icon className="w-4 h-4" /> {label}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10">
          <div className="flex items-center gap-3 mb-3">
            <span className="w-9 h-9 rounded-full bg-brand-700 ring-1 ring-white/20 grid place-items-center text-xs font-bold">{initials}</span>
            <div className="min-w-0">
              <p className="text-sm font-medium truncate">{user.full_name}</p>
              <p className="text-xs text-brand-200">{ROLE_LABEL[user.role] || user.role.replace(/_/g, ' ')}</p>
            </div>
          </div>
          <button onClick={handleLogout}
                  className="flex items-center gap-2 text-sm text-brand-100/80 hover:text-white transition">
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </aside>

      {/* Faint emblem behind every page */}
      <Watermark className="fixed -bottom-28 -right-28 z-0 w-[34rem] opacity-[0.05]" />

      <main className="relative z-10 flex-1 min-w-0 p-6 lg:p-8 overflow-auto">{children}</main>
    </div>
  )
}