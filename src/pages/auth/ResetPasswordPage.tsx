import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { validatePassword } from '../../lib/validation'

export default function ResetPasswordPage() {
  const { session, loading, recovery, clearRecovery } = useAuth()
  const nav = useNavigate()
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); const [busy, setBusy] = useState(false)

  if (loading) return <p className="p-10 text-center text-sm">Validando o link…</p>
  if (!recovery || !session) return (
    <main className="mx-auto max-w-md px-5 py-16 text-center"><p className="mb-4">Este link de redefinição é inválido ou expirou.</p>
      <Link className="btn" to="/entrar">Pedir um novo link</Link></main>)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const invalid = validatePassword(pw, pw2)
    if (invalid) return setMsg({ ok: false, text: invalid })
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: pw })
    setBusy(false)
    if (error) return setMsg({ ok: false, text: error.message })
    setMsg({ ok: true, text: 'Senha atualizada! Redirecionando…' })
    setTimeout(() => { clearRecovery(); nav('/', { replace: true }) }, 1200)
  }
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5">
      <form onSubmit={submit} className="card space-y-3"><h1 className="text-2xl">Criar nova senha</h1>
        <input className="input" type="password" placeholder="Nova senha" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} />
        <input className="input" type="password" placeholder="Confirme a nova senha" required value={pw2} onChange={(e) => setPw2(e.target.value)} />
        {msg && <p role="status" className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? 'bg-blush text-rosewood' : 'bg-red-50 text-red-800'}`}>{msg.text}</p>}
        <button className="btn w-full" disabled={busy}>{busy ? 'Salvando…' : 'Salvar nova senha'}</button></form>
    </main>
  )
}
