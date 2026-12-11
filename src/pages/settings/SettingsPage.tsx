import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { Field } from '../../components/ui/Modal'
import { uploadMedia } from '../../lib/util'

const TEXT: [string, string][] = [['studio_name', 'Nome do estúdio'], ['owner_name', 'Seu nome'], ['phone', 'Telefone / WhatsApp'], ['address', 'Endereço'], ['city', 'Cidade'], ['state', 'UF'], ['instagram', 'Instagram (sem @)']]
type P = Record<string, string | number | boolean | null>

export default function SettingsPage() {
  const { session } = useAuth()
  const [p, setP] = useState<P | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => { supabase.from('profiles').select('*').single().then(({ data }) => setP(data)) }, [])
  if (!p) return <p className="p-10 text-center text-sm">Carregando…</p>
  const set = (k: string, v: string | number | boolean) => setP({ ...p, [k]: v })

  async function photo(file?: File) {
    if (!file) return
    try { set('avatar_url', await uploadMedia(session!.user.id, file, 'avatar')) } catch (e) { setMsg({ ok: false, text: (e as Error).message }) }
  }
  async function save(ev: FormEvent) {
    ev.preventDefault()
    const keys = [...TEXT.map(([k]) => k), 'bio', 'cancellation_policy', 'avatar_url', 'auto_confirm', 'min_notice_hours', 'max_days_ahead']
    const { error } = await supabase.from('profiles').update(Object.fromEntries(keys.map((k) => [k, p![k] === '' ? null : p![k]]))).eq('id', session!.user.id)
    setMsg(error ? { ok: false, text: 'Não foi possível salvar.' } : { ok: true, text: 'Configurações salvas.' })
  }

  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
      <h1 className="text-3xl">Ajustes do estúdio</h1>
      <form onSubmit={save} className="card space-y-3">
        <div className="flex items-center gap-3">{p.avatar_url ? <img src={String(p.avatar_url)} alt="Foto do perfil" className="h-16 w-16 rounded-full object-cover" /> : <div className="h-16 w-16 rounded-full bg-blush" />}
          <label className="btn-ghost cursor-pointer">Trocar foto ou logotipo<input type="file" accept="image/*" className="sr-only" onChange={(ev) => photo(ev.target.files?.[0])} /></label></div>
        {TEXT.map(([k, l]) => <Field key={k} label={l} required={k === 'studio_name'} value={String(p[k] ?? '')} onChange={(ev) => set(k, ev.target.value)} />)}
        <label className="block text-sm"><span className="mb-1 block">Sobre o estúdio</span><textarea className="input" rows={3} value={String(p.bio ?? '')} onChange={(ev) => set('bio', ev.target.value)} /></label>
        <label className="block text-sm"><span className="mb-1 block">Política de cancelamento</span><textarea className="input" rows={2} value={String(p.cancellation_policy ?? '')} onChange={(ev) => set('cancellation_policy', ev.target.value)} /></label>
        <div className="grid grid-cols-2 gap-2"><Field label="Antecedência mínima (horas)" type="number" min="0" value={String(p.min_notice_hours)} onChange={(ev) => set('min_notice_hours', Number(ev.target.value))} />
          <Field label="Reservas até (dias à frente)" type="number" min="1" value={String(p.max_days_ahead)} onChange={(ev) => set('max_days_ahead', Number(ev.target.value))} /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(p.auto_confirm)} onChange={(ev) => set('auto_confirm', ev.target.checked)} />Confirmar agendamentos online automaticamente</label>
        {msg && <p role="status" className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? 'bg-blush text-rosewood' : 'bg-red-50 text-red-800'}`}>{msg.text}</p>}
        <button className="btn w-full">Salvar</button>
      </form>
    </main>
  )
}
