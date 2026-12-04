import { Routes, Route, Navigate } from 'react-router-dom'
import ProtectedRoute from './routes/ProtectedRoute'
import LoginPage from './pages/auth/LoginPage'
import AdminDashboard from './pages/admin/AdminDashboard'
import UserManagement from './pages/admin/UserManagement'
import ElectionSettings from './pages/admin/ElectionSettings'
import AuditLogs from './pages/admin/AuditLogs'
import SupervisorDashboard from './pages/supervisor/SupervisorDashboard'
import ReviewQueue from './pages/supervisor/ReviewQueue'
import ClerkDashboard from './pages/clerk/ClerkDashboard'
import RegisterVoter from './pages/clerk/RegisterVoter'
import SearchIssue from './pages/clerk/SearchIssue'
import MyActivity from './pages/clerk/MyActivity'
import ReportsPage from './pages/ReportsPage'
import VotersPage from './pages/VotersPage'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<Navigate to="/login" replace />} />

      <Route path="/admin" element={<ProtectedRoute roles={['SUPER_ADMIN']}><AdminDashboard /></ProtectedRoute>} />
      <Route path="/admin/voters" element={<ProtectedRoute roles={['SUPER_ADMIN']}><VotersPage /></ProtectedRoute>} />
      <Route path="/admin/users" element={<ProtectedRoute roles={['SUPER_ADMIN']}><UserManagement /></ProtectedRoute>} />
      <Route path="/admin/settings" element={<ProtectedRoute roles={['SUPER_ADMIN']}><ElectionSettings /></ProtectedRoute>} />
      <Route path="/admin/audit" element={<ProtectedRoute roles={['SUPER_ADMIN']}><AuditLogs /></ProtectedRoute>} />

      <Route path="/supervisor" element={<ProtectedRoute roles={['ELECTION_SUPERVISOR']}><SupervisorDashboard /></ProtectedRoute>} />
      <Route path="/supervisor/review" element={<ProtectedRoute roles={['ELECTION_SUPERVISOR']}><ReviewQueue /></ProtectedRoute>} />
      <Route path="/supervisor/voters" element={<ProtectedRoute roles={['ELECTION_SUPERVISOR']}><VotersPage /></ProtectedRoute>} />

      <Route path="/clerk" element={<ProtectedRoute roles={['CLERK']}><ClerkDashboard /></ProtectedRoute>} />
      <Route path="/clerk/register" element={<ProtectedRoute roles={['CLERK']}><RegisterVoter /></ProtectedRoute>} />
      <Route path="/clerk/search" element={<ProtectedRoute roles={['CLERK']}><SearchIssue /></ProtectedRoute>} />
      <Route path="/clerk/activity" element={<ProtectedRoute roles={['CLERK']}><MyActivity /></ProtectedRoute>} />

      <Route path="/reports" element={<ProtectedRoute roles={['SUPER_ADMIN', 'ELECTION_SUPERVISOR']}><ReportsPage /></ProtectedRoute>} />

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  )
}