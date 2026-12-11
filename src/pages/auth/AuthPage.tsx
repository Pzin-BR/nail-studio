import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'

const toSlug = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30)

type Mode = 'login' | 'signup' | 'reset'
const TITLE: Record<Mode, string> = { login: 'Entrar no seu estúdio', signup: 'Criar conta', reset: 'Redefinir senha' }

export default function AuthPage() {
  const { session, recovery } = useAuth()
  const [mode, setMode] = useState<Mode>('login')
  const [f, setF] = useState({ studio: '', email: '', password: '' })
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  if (session) return <Navigate to={recovery ? '/redefinir-senha' : '/'} replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setMsg(null)
    let error: { message: string } | null = null
    if (mode === 'login') {
      const r = await supabase.auth.signInWithPassword({ email: f.email, password: f.password })
      error = r.error
    } else if (mode === 'signup') {
      const r = await supabase.auth.signUp({
        email: f.email, password: f.password,
        options: { data: { studio_name: f.studio.trim(), slug: toSlug(f.studio) } },
      })
      error = r.error
      if (!error && !r.data.session) setMsg({ ok: true, text: 'Enviamos um link de confirmação para o seu e-mail.' })
    } else {
      const r = await supabase.auth.resetPasswordForEmail(f.email, { redirectTo: `${window.location.origin}/redefinir-senha` })
      error = r.error
      if (!error) setMsg({ ok: true, text: 'Se o e-mail estiver cadastrado, você receberá o link para redefinir a senha.' })
    }
    if (error) setMsg({ ok: false, text: error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : error.message })
    setBusy(false)
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-10">
      <h1 className="mb-1 text-4xl text-cocoa">Nail Studio</h1>
      <p className="mb-6 text-sm">Agenda, clientes e financeiro do seu estúdio em um só lugar.</p>
      <form onSubmit={submit} className="card space-y-3">
        <h2 className="text-xl">{TITLE[mode]}</h2>
        {mode === 'signup' && (
          <input className="input" placeholder="Nome do estúdio" required minLength={2} value={f.studio} onChange={(e) => setF({ ...f, studio: e.target.value })} />
        )}
        <input className="input" type="email" placeholder="E-mail" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        {mode !== 'reset' && (
          <input className="input" type="password" placeholder="Senha (mínimo 8 caracteres)" required minLength={8} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        )}
        {msg && <p role="status" className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? 'bg-blush text-rosewood' : 'bg-red-50 text-red-800'}`}>{msg.text}</p>}
        <button className="btn w-full" disabled={busy}>{busy ? 'Aguarde…' : mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Criar conta' : 'Enviar link'}</button>
        <div className="flex justify-between text-sm text-rosewood">
          {mode === 'login' ? (
            <>
              <button type="button" onClick={() => setMode('signup')}>Criar conta</button>
              <button type="button" onClick={() => setMode('reset')}>Esqueci a senha</button>
            </>
          ) : (
            <button type="button" onClick={() => setMode('login')}>Voltar para o login</button>
          )}
        </div>
      </form>
    </main>
  )
}
