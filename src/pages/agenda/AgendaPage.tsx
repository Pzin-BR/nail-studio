import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ChevronLeft, ChevronRight, MessageCircle, Plus } from 'lucide-react'
import { supabase, brl } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import Modal, { Field } from '../../components/ui/Modal'
import { addDays, at, hm, monthRange, waLink, ymd } from '../../lib/util'

type Status = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show'
type Appt = { id: string; client_id: string; service_id: string; starts_at: string; ends_at: string; price: number; status: Status; notes: string | null; clients: { full_name: string; phone: string } | null; services: { name: string } | null }
type Svc = { id: string; name: string; price: number; duration_min: number; buffer_min: number }
type Rule = { weekday: number; start_time: string; end_time: string }
type Block = { starts_at: string; ends_at: string; reason: string | null }
type View = 'day' | 'week' | 'month'
const LABEL: Record<Status, string> = { pending: 'Pendente', confirmed: 'Confirmado', completed: 'Concluído', cancelled: 'Cancelado', no_show: 'Faltou' }
const TONE: Record<Status, string> = { pending: 'bg-amber-100 text-amber-900', confirmed: 'bg-blush text-rosewood', completed: 'bg-emerald-100 text-emerald-900', cancelled: 'bg-stone-200 text-stone-600', no_show: 'bg-red-100 text-red-800' }
const DOT: Record<Status, string> = { pending: 'bg-amber-400', confirmed: 'bg-petal', completed: 'bg-emerald-500', cancelled: 'bg-stone-400', no_show: 'bg-red-500' }
const VIEWS: [View, string][] = [['day', 'Dia'], ['week', 'Semana'], ['month', 'Mês']]
const blank = { id: '', client_id: '', service_id: '', date: '', time: '09:00', price: '', status: 'confirmed' as Status, notes: '' }

function range(view: View, a: string): [string, string] {
  if (view === 'day') return [a, addDays(a, 1)]
  if (view === 'week') { const s = addDays(a, -((new Date(`${a}T12:00:00Z`).getUTCDay() + 6) % 7)); return [s, addDays(s, 7)] }
  return monthRange(a)
}

export default function AgendaPage() {
  const { session } = useAuth()
  const [view, setView] = useState<View>('week')
  const [anchor, setAnchor] = useState(ymd(new Date()))
  const [appts, setAppts] = useState<Appt[]>([])
  const [rules, setRules] = useState<Rule[]>([])
  const [blocks, setBlocks] = useState<Block[]>([])
  const [clients, setClients] = useState<{ id: string; full_name: string }[]>([])
  const [svcs, setSvcs] = useState<Svc[]>([])
  const [form, setForm] = useState<typeof blank | null>(null)
  const [err, setErr] = useState('')
  const [s, e] = range(view, anchor)
  const [sel, setSel] = useState(ymd(new Date()))
  const mondayOf = (d: string) => addDays(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7))
  const [fs, fe] = view === 'month' ? [mondayOf(s), addDays(mondayOf(addDays(e, -1)), 7)] : [s, e]

  const load = useCallback(async () => {
    const [a, r, b] = await Promise.all([
      supabase.from('appointments').select('*, clients(full_name,phone), services(name)').gte('starts_at', at(fs).toISOString()).lt('starts_at', at(fe).toISOString()).order('starts_at'),
      supabase.from('availability_rules').select('weekday,start_time,end_time').order('start_time'),
      supabase.from('blocked_periods').select('starts_at,ends_at,reason').lt('starts_at', at(fe).toISOString()).gt('ends_at', at(fs).toISOString()),
    ])
    setAppts((a.data ?? []) as Appt[]); setRules((r.data ?? []) as Rule[]); setBlocks((b.data ?? []) as Block[])
  }, [fs, fe])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    supabase.from('clients').select('id,full_name').order('full_name').then(({ data }) => setClients(data ?? []))
    supabase.from('services').select('id,name,price,duration_min,buffer_min').eq('active', true).order('name').then(({ data }) => setSvcs((data ?? []) as Svc[]))
  }, [])

  const move = (dir: 1 | -1) => setAnchor(view === 'month' ? (dir > 0 ? e : addDays(s, -1).slice(0, 8) + '01') : addDays(anchor, dir * (view === 'day' ? 1 : 7)))
  const days: string[] = []
  for (let d = s; d < e; d = addDays(d, 1)) days.push(d)
  const byDay = (d: string) => appts.filter((a) => ymd(a.starts_at) === d)
  const grid: string[] = []
  for (let d = fs; d < fe; d = addDays(d, 1)) grid.push(d)
  const shown = view === 'month' ? [sel >= s && sel < e ? sel : s] : days

  async function setStatus(a: Appt, status: Status) {
    if (status === 'cancelled' && !confirm('Cancelar este atendimento?')) return
    await supabase.from('appointments').update({ status }).eq('id', a.id); load()
  }
  function open(a?: Appt) {
    setErr('')
    setForm(a ? { id: a.id, client_id: a.client_id, service_id: a.service_id, date: ymd(a.starts_at), time: hm(a.starts_at), price: String(a.price), status: a.status, notes: a.notes ?? '' }
      : { ...blank, date: view === 'day' ? anchor : ymd(new Date()) })
  }
  async function save(ev: FormEvent) {
    ev.preventDefault()
    const sv = svcs.find((x) => x.id === form!.service_id)
    if (!form || !sv) return setErr('Escolha o serviço.')
    const start = at(form.date, form.time)
    const row = { client_id: form.client_id, service_id: sv.id, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + (sv.duration_min + sv.buffer_min) * 60000).toISOString(), price: Number(form.price), status: form.status, notes: form.notes || null }
    const r = form.id ? await supabase.from('appointments').update(row).eq('id', form.id) : await supabase.from('appointments').insert({ ...row, professional_id: session!.user.id })
    if (r.error) return setErr(r.error.code === '23P01' ? 'Conflito: já existe um atendimento nesse horário.' : 'Não foi possível salvar.')
    setForm(null); load()
  }

  const dayInfo = (d: string) => {
    const wd = new Date(`${d}T12:00:00Z`).getUTCDay()
    const rs = rules.filter((r) => r.weekday === wd).map((r) => `${r.start_time.slice(0, 5)}–${r.end_time.slice(0, 5)}`)
    const bl = blocks.filter((b) => b.starts_at < at(addDays(d, 1)).toISOString() && b.ends_at > at(d).toISOString())
    return { rs, bl }
  }

  return (
    <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      <header className="flex items-center justify-between"><h1 className="text-3xl">Agenda</h1>
        <button className="btn gap-1" onClick={() => open()}><Plus size={16} />Agendar</button></header>
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1">{VIEWS.map(([v, l]) => <button key={v} aria-pressed={view === v} onClick={() => setView(v)} className={`rounded-full px-4 py-1.5 text-sm ${view === v ? 'bg-rosewood text-white' : 'bg-white'}`}>{l}</button>)}</div>
        <div className="flex items-center gap-1"><button aria-label="Anterior" className="btn-ghost !px-2" onClick={() => move(-1)}><ChevronLeft size={16} /></button>
          <button className="btn-ghost" onClick={() => setAnchor(ymd(new Date()))}>Hoje</button>
          <button aria-label="Próximo" className="btn-ghost !px-2" onClick={() => move(1)}><ChevronRight size={16} /></button></div>
      </div>
      <p className="text-sm">{view === 'month' ? new Date(`${s}T12:00:00Z`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : `${s.split('-').reverse().slice(0, 2).join('/')} a ${addDays(e, -1).split('-').reverse().slice(0, 2).join('/')}`} · {appts.filter((a) => a.status !== 'cancelled' && ymd(a.starts_at) >= s && ymd(a.starts_at) < e).length} atendimentos</p>
      {view === 'month' && (<div className="card !p-2"><div className="grid grid-cols-7 text-center text-xs">{['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((w) => <span key={w} className="py-1 font-medium">{w}</span>)}</div>
        <div className="grid grid-cols-7 gap-1">{grid.map((d) => { const l = byDay(d).filter((a) => a.status !== 'cancelled'); const inM = d >= s && d < e; return (
          <button key={d} onClick={() => { setSel(d); if (!inM) setAnchor(d) }} aria-label={`${d.split('-').reverse().join('/')}, ${l.length} atendimentos`} aria-pressed={d === sel}
            className={`flex min-h-14 flex-col items-center rounded-xl p-1 text-xs transition ${inM ? '' : 'opacity-40'} ${d === sel ? 'bg-blush ring-2 ring-rosewood' : 'hover:bg-nude/50'} ${d === ymd(new Date()) ? 'font-bold' : ''}`}>
            <span>{Number(d.slice(8))}</span>{l.length > 0 && <span className="mt-0.5 rounded-full bg-rosewood px-1.5 text-[10px] text-white">{l.length}</span>}
            <span className="mt-0.5 flex gap-0.5">{l.slice(0, 3).map((a) => <i key={a.id} className={`h-1.5 w-1.5 rounded-full ${DOT[a.status]}`} />)}</span></button>) })}</div></div>)}
      {shown.map((d) => { const { rs, bl } = dayInfo(d); const list = byDay(d); return (
        <section key={d} className="card space-y-2">
          <div><h2 className="text-lg capitalize">{new Date(`${d}T12:00:00Z`).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', timeZone: 'UTC' })}</h2>
            <p className="text-xs">{rs.length ? `Atendo: ${rs.join(' · ')}` : 'Folga'}{bl.map((b) => ` · Bloqueado ${hm(b.starts_at)}–${hm(b.ends_at)}${b.reason ? ` (${b.reason})` : ''}`)}</p></div>
          {list.length === 0 && <p className="text-sm">Dia livre.</p>}
          {list.map((a) => (
            <div key={a.id} className="space-y-2 rounded-2xl border border-nude p-3 text-sm">
              <div className="flex items-start justify-between gap-2"><div><p className="font-medium">{hm(a.starts_at)}–{hm(a.ends_at)} · {a.clients?.full_name}</p><p>{a.services?.name} · {brl(Number(a.price))}</p></div>
                <span className={`rounded-full px-3 py-1 text-xs ${TONE[a.status]}`}>{LABEL[a.status]}</span></div>
              <div className="flex flex-wrap gap-2">
                {a.status === 'pending' && <button className="btn" onClick={() => setStatus(a, 'confirmed')}>Confirmar</button>}
                {a.status === 'confirmed' && <><button className="btn" onClick={() => setStatus(a, 'completed')}>Concluir</button><button className="btn-ghost" onClick={() => setStatus(a, 'no_show')}>Faltou</button></>}
                {(a.status === 'pending' || a.status === 'confirmed') && <><button className="btn-ghost" onClick={() => open(a)}>Editar / remarcar</button><button className="btn-ghost" onClick={() => setStatus(a, 'cancelled')}>Cancelar</button></>}
                {a.clients && <a className="btn-ghost gap-1" target="_blank" rel="noreferrer" href={waLink(a.clients.phone, `Olá, ${a.clients.full_name}! Seu horário de ${a.services?.name} é às ${hm(a.starts_at)} do dia ${d.split('-').reverse().join('/')}. Posso confirmar?`)}><MessageCircle size={14} />WhatsApp</a>}
              </div></div>))}
        </section>) })}
      {form && (
        <Modal title={form.id ? 'Editar atendimento' : 'Novo atendimento'} onClose={() => setForm(null)}>
          <form onSubmit={save} className="space-y-3">
            <label className="block text-sm"><span className="mb-1 block">Cliente</span>
              <select className="input" required value={form.client_id} onChange={(ev) => setForm({ ...form, client_id: ev.target.value })}>
                <option value="">Selecione…</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}</select>
              {clients.length === 0 && <span className="text-xs">Cadastre a cliente primeiro, em Clientes.</span>}</label>
            <label className="block text-sm"><span className="mb-1 block">Serviço</span>
              <select className="input" required value={form.service_id} onChange={(ev) => setForm({ ...form, service_id: ev.target.value, price: String(svcs.find((x) => x.id === ev.target.value)?.price ?? '') })}>
                <option value="">Selecione…</option>{svcs.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.duration_min} min)</option>)}</select></label>
            <div className="grid grid-cols-2 gap-2"><Field label="Data" type="date" required value={form.date} onChange={(ev) => setForm({ ...form, date: ev.target.value })} />
              <Field label="Horário" type="time" required value={form.time} onChange={(ev) => setForm({ ...form, time: ev.target.value })} /></div>
            <Field label="Valor (R$)" type="number" min="0" step="0.01" required value={form.price} onChange={(ev) => setForm({ ...form, price: ev.target.value })} />
            <Field label="Observações" value={form.notes} onChange={(ev) => setForm({ ...form, notes: ev.target.value })} />
            {err && <p role="alert" className="text-sm text-red-800">{err}</p>}
            <button className="btn w-full">{form.id ? 'Salvar alterações' : 'Agendar'}</button>
          </form>
        </Modal>)}
    </main>
  )
}
