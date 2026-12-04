import { useEffect, useState } from 'react'
import api from '../../api/client'
import DashboardLayout from '../../layouts/DashboardLayout'

export default function AuditLogs() {
  const [logs, setLogs] = useState([])
  useEffect(() => { api.get('/api/admin/audit-logs').then((r) => setLogs(r.data)) }, [])

  return (
    <DashboardLayout>
      <h1 className="text-2xl font-bold mb-6">Audit Logs</h1>
      <div className="bg-white rounded-xl shadow overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left">
            <tr><th className="px-4 py-3">Time</th><th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Action</th><th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Reason</th></tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id} className="border-t">
                <td className="px-4 py-3 whitespace-nowrap">{new Date(l.created_at).toLocaleString()}</td>
                <td className="px-4 py-3">{l.username}</td>
                <td className="px-4 py-3 font-medium">{l.action}</td>
                <td className="px-4 py-3 text-slate-500">{l.entity_type} {l.entity_id}</td>
                <td className="px-4 py-3 text-slate-500">{l.reason || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </DashboardLayout>
  )
}