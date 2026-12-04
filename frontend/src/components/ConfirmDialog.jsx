export default function ConfirmDialog({ open, title, message, confirmText = 'Confirm', onConfirm, onCancel, busy }) {
  if (!open) return null
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl p-6 w-full max-w-md shadow-xl">
        <h3 className="text-lg font-bold mb-2">{title}</h3>
        <p className="text-sm text-slate-600 mb-6">{message}</p>
        <div className="flex justify-end gap-3">
          <button onClick={onCancel} disabled={busy}
                  className="px-4 py-2 text-sm rounded-lg border hover:bg-slate-50">Cancel</button>
          <button onClick={onConfirm} disabled={busy}
                  className="px-4 py-2 text-sm rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50">
            {busy ? 'Processing...' : confirmText}
          </button>
        </div>
      </div>
    </div>
  )
}