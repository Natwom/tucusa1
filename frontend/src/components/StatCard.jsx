export default function StatCard({ title, value, icon: Icon }) {
  return (
    <div className="bg-white rounded-xl shadow p-5 flex items-center gap-4">
      {Icon && <div className="p-3 bg-blue-50 rounded-lg"><Icon className="w-6 h-6 text-blue-700" /></div>}
      <div>
        <p className="text-sm text-slate-500">{title}</p>
        <p className="text-2xl font-bold text-slate-800">{value ?? 0}</p>
      </div>
    </div>
  )
}