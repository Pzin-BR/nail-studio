import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { Field } from '../../components/ui/Modal'
import { addDays, at, dt, hm, ymd } from '../../lib/util'

type Rule = { id: string; weekday: number; start_time: string; end_time: string }
type Block = { id: string; starts_at: string; ends_at: string; reason: string | null }
const DAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

export default function AvailabilityPage() {
  const { session } = useAuth()
  const [rules, setRules] = useState<Rule[]>([]); const [blocks, setBlocks] = useState<Block[]>([])
  const [r, setR] = useState({ weekday: '1', start: '09:00', end: '12:00' })
  const [b, setB] = useState({ date: ymd(new Date()), all: true, start: '12:00', end: '13:00', reason: '' })
  const [err, setErr] = useState('')

  const load = useCallback(async () => {
    const [a, c] = await Promise.all([
      supabase.from('availability_rules').select('*').order('start_time'),
      supabase.from('blocked_periods').select('*').gte('ends_at', new Date().toISOString()).order('starts_at'),
    ])
    setRules((a.data ?? []) as Rule[]); setBlocks((c.data ?? []) as Block[])
  }, [])
  useEffect(() => { load() }, [load])

  async function addRule(ev: FormEvent) {
    ev.preventDefault(); setErr('')
    if (r.end <= r.start) return setErr('O término precisa ser depois do início.')
    const { error } = await supabase.from('availability_rules').insert({ professional_id: session!.user.id, weekday: Number(r.weekday), start_time: r.start, end_time: r.end })
    if (error) return setErr('Não foi possível salvar o horário.')
    load()
  }
  async function addBlock(ev: FormEvent) {
    ev.preventDefault(); setErr('')
    const starts = at(b.date, b.all ? '00:00' : b.start), ends = b.all ? at(addDays(b.date, 1)) : at(b.date, b.end)
    if (ends <= starts) return setErr('O término precisa ser depois do início.')
    const { error } = await supabase.from('blocked_periods').insert({ professional_id: session!.user.id, starts_at: starts.toISOString(), ends_at: ends.toISOString(), reason: b.reason || null })
    if (error) return setErr('Não foi possível salvar o bloqueio.')
    setB({ ...b, reason: '' }); load()
  }
  const del = async (table: string, id: string) => { await supabase.from(table).delete().eq('id', id); load() }

  return (
    <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      <h1 className="text-3xl">Horários</h1>
      <p className="text-sm">É com base nestes horários que sua página de agendamento mostra as vagas.</p>
      <section className="card space-y-3"><h2 className="text-xl">Dias e horários de atendimento</h2>
        <p className="text-xs">Use duas faixas no mesmo dia para marcar o intervalo de almoço (ex.: 09:00–12:00 e 13:00–18:00).</p>
        {DAYS.map((name, i) => { const rs = rules.filter((x) => x.weekday === i); return (
          <div key={name} className="flex flex-wrap items-center gap-2 text-sm"><span className="w-20 font-medium">{name}</span>
            {rs.length === 0 && <span>Folga</span>}
            {rs.map((x) => <span key={x.id} className="flex items-center gap-1 rounded-full bg-blush px-3 py-1 text-rosewood">{x.start_time.slice(0, 5)}–{x.end_time.slice(0, 5)}
              <button aria-label="Remover faixa" onClick={() => del('availability_rules', x.id)}><Trash2 size={13} /></button></span>)}</div>) })}
        <form onSubmit={addRule} className="grid grid-cols-3 items-end gap-2 sm:grid-cols-4">
          <label className="text-sm"><span className="mb-1 block">Dia</span><select className="input" value={r.weekday} onChange={(ev) => setR({ ...r, weekday: ev.target.value })}>{DAYS.map((n, i) => <option key={n} value={i}>{n}</option>)}</select></label>
          <Field label="Das" type="time" required value={r.start} onChange={(ev) => setR({ ...r, start: ev.target.value })} />
          <Field label="Às" type="time" required value={r.end} onChange={(ev) => setR({ ...r, end: ev.target.value })} />
          <button className="btn col-span-3 sm:col-span-1">Adicionar faixa</button></form></section>
      <section className="card space-y-3"><h2 className="text-xl">Folgas, feriados e bloqueios</h2>
        <form onSubmit={addBlock} className="grid grid-cols-2 items-end gap-2">
          <Field label="Data" type="date" required min={ymd(new Date())} value={b.date} onChange={(ev) => setB({ ...b, date: ev.target.value })} />
          <label className="flex items-center gap-2 pb-3 text-sm"><input type="checkbox" checked={b.all} onChange={(ev) => setB({ ...b, all: ev.target.checked })} />Dia inteiro</label>
          {!b.all && <><Field label="Das" type="time" required value={b.start} onChange={(ev) => setB({ ...b, start: ev.target.value })} /><Field label="Às" type="time" required value={b.end} onChange={(ev) => setB({ ...b, end: ev.target.value })} /></>}
          <div className="col-span-2"><Field label="Motivo (opcional)" value={b.reason} onChange={(ev) => setB({ ...b, reason: ev.target.value })} /></div>
          <button className="btn col-span-2">Bloquear</button></form>
        {err && <p role="alert" className="text-sm text-red-800">{err}</p>}
        {blocks.length === 0 && <p className="text-sm">Nenhum bloqueio futuro.</p>}
        <ul className="divide-y divide-nude text-sm">{blocks.map((x) => (<li key={x.id} className="flex items-center justify-between py-2"><span>{dt(x.starts_at)} · {hm(x.starts_at)}–{hm(x.ends_at)}{x.reason ? ` · ${x.reason}` : ''}</span>
          <button aria-label="Remover bloqueio" onClick={() => del('blocked_periods', x.id)}><Trash2 size={16} /></button></li>))}</ul></section>
    </main>
  )
}
