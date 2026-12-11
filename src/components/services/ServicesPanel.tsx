import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { supabase, brl } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import Modal, { Field } from '../ui/Modal'

type Service = { id: string; name: string; description: string | null; price: number; duration_min: number; buffer_min: number; active: boolean }
const blank = { id: '', name: '', description: '', price: '', duration: '60', buffer: '0', active: true }

export default function ServicesPanel() {
  const { session } = useAuth()
  const [items, setItems] = useState<Service[]>([])
  const [f, setF] = useState<typeof blank | null>(null)
  const [err, setErr] = useState('')
  const load = useCallback(async () => {
    const { data } = await supabase.from('services').select('*').order('name'); setItems((data ?? []) as Service[])
  }, [])
  useEffect(() => { load() }, [load])

  const open = (s?: Service) => { setErr(''); setF(s ? { id: s.id, name: s.name, description: s.description ?? '', price: String(s.price), duration: String(s.duration_min), buffer: String(s.buffer_min), active: s.active } : blank) }
  async function save(e: FormEvent) {
    e.preventDefault()
    const row = { name: f!.name.trim(), description: f!.description || null, price: Number(f!.price), duration_min: Number(f!.duration), buffer_min: Number(f!.buffer), active: f!.active }
    const r = f!.id ? await supabase.from('services').update(row).eq('id', f!.id) : await supabase.from('services').insert({ ...row, professional_id: session!.user.id })
    if (r.error) return setErr('Não foi possível salvar. Confira os valores.')
    setF(null); load()
  }
  async function remove() {
    if (!confirm('Excluir este serviço?')) return
    const { error } = await supabase.from('services').delete().eq('id', f!.id)
    if (error) return setErr(error.code === '23503' ? 'Este serviço está no histórico de atendimentos. Desative-o em vez de excluir.' : 'Não foi possível excluir.')
    setF(null); load()
  }
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF({ ...f!, [k]: e.target.value })

  return (
    <section className="card">
      <div className="mb-3 flex items-center justify-between"><h2 className="text-xl">Serviços</h2><button className="btn gap-1" onClick={() => open()}><Plus size={16} />Novo</button></div>
      {items.length === 0 && <p className="text-sm">Cadastre o primeiro serviço para ele aparecer na sua página de agendamento.</p>}
      <ul className="divide-y divide-nude">{items.map((s) => (
        <li key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
          <span className={s.active ? '' : 'opacity-50'}>{s.name} · {brl(Number(s.price))} · {s.duration_min + s.buffer_min} min{s.active ? '' : ' (inativo)'}</span>
          <button className="btn-ghost gap-1" onClick={() => open(s)}><Pencil size={14} />Editar</button></li>))}</ul>
      {f && (<Modal title={f.id ? 'Editar serviço' : 'Novo serviço'} onClose={() => setF(null)}>
        <form onSubmit={save} className="space-y-3">
          <Field label="Nome" required value={f.name} onChange={set('name')} />
          <Field label="Descrição" value={f.description} onChange={set('description')} />
          <div className="grid grid-cols-3 gap-2"><Field label="Preço (R$)" type="number" min="0" step="0.01" required value={f.price} onChange={set('price')} />
            <Field label="Duração (min)" type="number" min="5" step="5" required value={f.duration} onChange={set('duration')} />
            <Field label="Extra (min)" type="number" min="0" step="5" value={f.buffer} onChange={set('buffer')} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />Ativo na página de agendamento</label>
          {err && <p role="alert" className="text-sm text-red-800">{err}</p>}
          <div className="flex gap-2"><button className="btn flex-1">Salvar</button>{f.id && <button type="button" className="btn-ghost" onClick={remove}>Excluir</button>}</div>
        </form></Modal>)}
    </section>
  )
}
