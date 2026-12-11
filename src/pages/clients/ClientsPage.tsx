import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Plus, Search } from 'lucide-react'
import { supabase, brl } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import Modal, { Field } from '../../components/ui/Modal'
import { dt } from '../../lib/util'

type Appt = { id: string; starts_at: string; status: string; services: { name: string } | null; transactions: { amount: number }[] }
type Client = { id: string; full_name: string; phone: string; email: string | null; birth_date: string | null; notes: string | null; created_at: string; appointments: Appt[] }
const blank = { full_name: '', phone: '', email: '', birth_date: '', notes: '' }
const STATUS: Record<string, string> = { pending: 'Pendente', confirmed: 'Confirmado', completed: 'Concluído', cancelled: 'Cancelado', no_show: 'Faltou' }

export default function ClientsPage() {
  const { session } = useAuth()
  const [list, setList] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<Client | 'new' | null>(null)
  const [f, setF] = useState(blank)
  const [err, setErr] = useState('')

  const load = useCallback(async () => {
    const { data } = await supabase.from('clients').select('*, appointments(id,starts_at,status,services(name),transactions(amount))').order('full_name')
    setList((data ?? []) as Client[]); setLoading(false)
  }, [])
  useEffect(() => { load() }, [load])

  const stats = (c: Client) => ({
    visits: c.appointments.filter((a) => a.status === 'completed').length,
    spent: c.appointments.reduce((s, a) => s + a.transactions.reduce((t, x) => t + Number(x.amount), 0), 0),
  })
  const shown = useMemo(() => list.filter((c) => `${c.full_name} ${c.phone}`.toLowerCase().includes(q.toLowerCase())), [list, q])
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  function open(c: Client | 'new') {
    setErr(''); setEdit(c)
    setF(c === 'new' ? blank : { full_name: c.full_name, phone: c.phone, email: c.email ?? '', birth_date: c.birth_date ?? '', notes: c.notes ?? '' })
  }
  async function save(e: FormEvent) {
    e.preventDefault()
    const phone = f.phone.replace(/\D/g, '')
    if (phone.length < 10) return setErr('Informe o telefone com DDD.')
    const row = { full_name: f.full_name.trim(), phone, email: f.email || null, birth_date: f.birth_date || null, notes: f.notes || null }
    const r = edit === 'new'
      ? await supabase.from('clients').insert({ ...row, professional_id: session!.user.id })
      : await supabase.from('clients').update(row).eq('id', (edit as Client).id)
    if (r.error) return setErr(r.error.code === '23505' ? 'Já existe uma cliente com esse telefone.' : 'Não foi possível salvar.')
    setEdit(null); load()
  }
  async function remove(c: Client) {
    if (!confirm(`Excluir ${c.full_name}?`)) return
    const { error } = await supabase.from('clients').delete().eq('id', c.id)
    if (error) return setErr(error.code === '23503' ? 'Esta cliente tem atendimentos e não pode ser excluída. Edite os dados se precisar.' : 'Não foi possível excluir.')
    setEdit(null); load()
  }

  return (
    <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      <header className="flex items-center justify-between"><h1 className="text-3xl">Clientes</h1>
        <button className="btn gap-1" onClick={() => open('new')}><Plus size={16} />Nova cliente</button></header>
      <div className="relative"><Search size={16} className="absolute left-3 top-3.5" />
        <input className="input pl-9" placeholder="Buscar por nome ou telefone" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {loading && <p className="text-sm">Carregando…</p>}
      {!loading && shown.length === 0 && <p className="card text-sm">{list.length ? 'Nenhuma cliente encontrada.' : 'Cadastre sua primeira cliente ou aguarde um agendamento pelo seu link.'}</p>}
      <ul className="space-y-2">
        {shown.map((c) => { const s = stats(c); return (
          <li key={c.id}><button onClick={() => open(c)} className="card flex w-full items-center justify-between text-left transition hover:shadow-md">
            <span><span className="font-medium">{c.full_name}</span>{s.visits >= 5 && <span className="ml-2 rounded-full bg-blush px-2 py-0.5 text-xs text-rosewood">Frequente</span>}
              <span className="block text-sm">{c.phone}</span></span>
            <span className="text-right text-sm"><span className="block">{s.visits} visitas</span><span className="block font-medium">{brl(s.spent)}</span></span>
          </button></li>) })}
      </ul>
      {edit && (
        <Modal title={edit === 'new' ? 'Nova cliente' : edit.full_name} onClose={() => setEdit(null)}>
          <form onSubmit={save} className="space-y-3">
            <Field label="Nome completo" required value={f.full_name} onChange={set('full_name')} />
            <Field label="Telefone (com DDD)" type="tel" required value={f.phone} onChange={set('phone')} />
            <Field label="E-mail (opcional)" type="email" value={f.email} onChange={set('email')} />
            <Field label="Nascimento (opcional)" type="date" value={f.birth_date} onChange={set('birth_date')} />
            <label className="block text-sm"><span className="mb-1 block">Observações particulares</span>
              <textarea className="input" rows={3} value={f.notes} onChange={set('notes')} /></label>
            {err && <p role="alert" className="text-sm text-red-800">{err}</p>}
            <div className="flex gap-2"><button className="btn flex-1">Salvar</button>
              {edit !== 'new' && <button type="button" className="btn-ghost" onClick={() => remove(edit)}>Excluir</button>}</div>
          </form>
          {edit !== 'new' && (<div><h3 className="mb-1 text-lg">Histórico</h3>
            <p className="mb-2 text-xs">Cliente desde {dt(edit.created_at)} · {stats(edit).visits} visitas · {brl(stats(edit).spent)}</p>
            {edit.appointments.length === 0 && <p className="text-sm">Sem atendimentos ainda.</p>}
            <ul className="divide-y divide-nude text-sm">{[...edit.appointments].sort((a, b) => b.starts_at.localeCompare(a.starts_at)).map((a) => (
              <li key={a.id} className="flex justify-between py-1.5"><span>{dt(a.starts_at)} · {a.services?.name}</span><span>{STATUS[a.status]}</span></li>))}</ul></div>)}
        </Modal>
      )}
    </main>
  )
}
