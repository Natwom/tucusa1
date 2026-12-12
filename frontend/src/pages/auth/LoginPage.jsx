import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { User, Lock, Eye, EyeOff, ShieldCheck, BadgeCheck, Activity, AlertCircle } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { errMsg } from '../../api/client'
import { Logo, Watermark } from '../../components/Logo'

const HOME = { SUPER_ADMIN: '/admin', ELECTION_SUPERVISOR: '/supervisor', CLERK: '/clerk' }

const FEATURES = [
  [BadgeCheck, 'Verified voter register', 'Every student checked and approved before a ballot is issued.'],
  [ShieldCheck, 'One ballot per voter', 'Duplicate issuance is blocked and every exception is audited.'],
  [Activity, 'Live election monitoring', 'Registrations, approvals and issuance tracked in real time.'],
]

export default function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState(false)
  const { register, handleSubmit, formState: { errors } } = useForm()

  if (user) return <Navigate to={HOME[user.role] || '/'} replace />

  const onSubmit = async (data) => {
    setBusy(true); setError('')
    try {
      const u = await login(data.username.trim(), data.password)
      navigate(HOME[u.role])
    } catch (e) {
      setError(errMsg(e, 'Login failed. Check your credentials.'))
    } finally { setBusy(false) }
  }

  const field = (hasError) =>
    `w-full pl-10 pr-3 py-2.5 rounded-lg border text-sm bg-white placeholder-slate-400 transition focus:outline-none focus:ring-2 ${
      hasError ? 'border-rose-400 focus:ring-rose-500/20' : 'border-slate-300 focus:ring-brand-600/25 focus:border-brand-600'}`

  return (
    <div className="min-h-screen flex page-bg">
      {/* Brand panel (desktop) */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden bg-gradient-to-br from-brand-950 via-brand-900 to-brand-700 text-white">
        <div className="absolute -top-32 -left-24 w-96 h-96 rounded-full bg-brand-500/25 blur-3xl" />
        <div className="absolute -bottom-40 -right-24 w-[28rem] h-[28rem] rounded-full bg-green-500/10 blur-3xl" />
        <Watermark className="absolute -bottom-32 -right-32 w-[36rem] opacity-[0.07]" />

        <div className="relative z-10 flex flex-col justify-between p-12 xl:p-16 w-full">
          <div className="flex items-center gap-4">
            <Logo size={72} className="ring-2 ring-white/25 shadow-lg shadow-black/30" />
            <div>
              <p className="text-xl font-bold tracking-wide leading-tight">TUCUSA</p>
              <p className="text-xs text-brand-200 leading-tight">Turkana County University Students Association</p>
              <p className="text-xs text-brand-200/80 leading-tight mt-0.5">Elections Management</p>
            </div>
          </div>

          <div>
            <h2 className="text-3xl xl:text-4xl font-bold leading-tight mb-4">
              Secure voter verification<br />and ballot issuance.
            </h2>
            <p className="text-brand-100/80 max-w-md mb-10">
              A single, auditable system for registering students, verifying eligibility and issuing ballot papers on election day.
            </p>
            <ul className="space-y-5 max-w-md">
              {FEATURES.map(([Icon, title, text]) => (
                <li key={title} className="flex gap-4">
                  <span className="shrink-0 w-10 h-10 rounded-lg bg-white/10 border border-white/15 grid place-items-center">
                    <Icon className="w-5 h-5 text-brand-200" />
                  </span>
                  <div>
                    <p className="font-semibold text-sm">{title}</p>
                    <p className="text-sm text-brand-100/70">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <p className="text-xs text-brand-200/70">© {new Date().getFullYear()} TUCUSA. Authorised personnel only.</p>
        </div>
      </div>

      {/* Form panel */}
      <div className="relative flex-1 flex items-center justify-center p-6 sm:p-10 overflow-hidden">
        <Watermark className="absolute -bottom-24 -right-24 w-[30rem] opacity-[0.05]" />

        <div className="relative z-10 w-full max-w-md">
          {/* Phone / tablet logo (the brand panel is hidden below lg) */}
          <div className="lg:hidden flex flex-col items-center text-center mb-8">
            <Logo size={88} className="shadow-lg shadow-brand-900/20 mb-3" />
            <p className="text-lg font-bold text-slate-900 leading-tight">TUCUSA</p>
            <p className="text-xs text-slate-500 leading-tight">Elections Management</p>
          </div>

          <div className="bg-white/95 backdrop-blur rounded-2xl border border-slate-200 shadow-xl shadow-brand-900/10 p-8 sm:p-10">
            <h1 className="text-2xl font-bold text-slate-900">Welcome back</h1>
            <p className="text-sm text-slate-500 mt-1 mb-8">Sign in with your staff account to continue.</p>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
              <div>
                <label htmlFor="username" className="block text-sm font-medium text-slate-700 mb-1.5">Username</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input id="username" autoFocus autoComplete="username" placeholder="Enter your username"
                         className={field(!!errors.username)}
                         {...register('username', { required: 'Username is required' })} />
                </div>
                {errors.username && <p className="text-xs text-rose-600 mt-1.5">{errors.username.message}</p>}
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input id="password" type={show ? 'text' : 'password'} autoComplete="current-password"
                         placeholder="Enter your password"
                         className={`${field(!!errors.password)} pr-10`}
                         {...register('password', { required: 'Password is required' })} />
                  <button type="button" onClick={() => setShow(!show)} tabIndex={-1}
                          aria-label={show ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-3 text-slate-400 hover:text-slate-600">
                    {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {errors.password && <p className="text-xs text-rose-600 mt-1.5">{errors.password.message}</p>}
              </div>

              {error && (
                <div role="alert" className="flex items-start gap-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 px-3 py-2.5 text-sm">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> <span>{error}</span>
                </div>
              )}

              <button disabled={busy}
                      className="w-full flex items-center justify-center gap-2 bg-brand-700 text-white rounded-lg py-2.5 text-sm font-semibold shadow-sm hover:bg-brand-800 focus:outline-none focus:ring-2 focus:ring-brand-600/40 disabled:opacity-60 transition">
                {busy && <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />}
                {busy ? 'Signing in…' : 'Sign in'}
              </button>
            </form>

            <p className="text-xs text-slate-400 text-center mt-8">
              Forgot your password? Contact the system administrator to have it reset.
            </p>
          </div>

          <p className="text-xs text-slate-400 text-center mt-6 lg:hidden">
            © {new Date().getFullYear()} TUCUSA. Authorised personnel only.
          </p>
        </div>
      </div>
    </div>
  )
}