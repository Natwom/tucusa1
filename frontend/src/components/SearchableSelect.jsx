import { useState, useEffect, useRef } from 'react'

export default function SearchableSelect({ label, options, value, onChange }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const ref = useRef(null)

  const selected = options.find((o) => o.id === value)
  const filtered = options.filter((o) =>
    (o.institution_name || o.name).toLowerCase().includes(query.toLowerCase()))

  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  return (
    <div className="relative" ref={ref}>
      <label className="block text-sm font-medium mb-1">{label}</label>
      <input
        className="w-full border rounded-lg px-3 py-2 text-sm"
        placeholder={selected ? (selected.institution_name || selected.name) : `Search ${label.toLowerCase()}...`}
        value={open ? query : (selected ? (selected.institution_name || selected.name) : '')}
        onFocus={() => { setOpen(true); setQuery('') }}
        onChange={(e) => setQuery(e.target.value)}
        required
      />
      {open && (
        <ul className="absolute z-20 w-full bg-white border rounded-lg mt-1 max-h-48 overflow-y-auto shadow-lg">
          {filtered.map((o) => (
            <li key={o.id}
                className="px-3 py-2 text-sm hover:bg-blue-50 cursor-pointer"
                onClick={() => { onChange(o.id); setOpen(false) }}>
              {o.institution_name || o.name}
            </li>
          ))}
          {filtered.length === 0 && <li className="px-3 py-2 text-sm text-slate-400">No matches</li>}
        </ul>
      )}
    </div>
  )
}