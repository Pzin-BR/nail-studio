import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase, brl } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import Modal, { Field } from '../../components/ui/Modal'
import { addDays, at, dt, monthRange, ymd } from '../../lib/util'
import { group, profit, rollingTotals, sum } from '../../lib/finance'

type Tx = { id: string; amount: number; method: string; paid_at: string; description: string | null; appointments: { services: { name: string } | null } | null }
type Exp = { id: string; description: string; category: string; amount: number; spent_on: string }
type Due = { id: string; starts_at: string; price: number; clients: { full_name: string } | null; services: { name: string } | null; transactions: { id: string }[] }
const METHOD: Record<string, string> = { pix: 'Pix', cash: 'Dinheiro', debit: 'Débito', credit: 'Crédito', other: 'Outros' }
const CAT: Record<string, string> = { materials: 'Materiais', products: 'Produtos', equipment: 'Equipamentos', rent: 'Aluguel', energy: 'Energia', water: 'Água', marketing: 'Marketing', other: 'Outros' }
const blank = { description: '', category: 'materials', amount: '', spent_on: ymd(new Date()) }

export default function FinancePage() {
  const { session } = useAuth()
  const today = ymd(new Date())
  const [month, setMonth] = useState(today.slice(0, 7))
  const [txs, setTxs] = useState<Tx[]>([]); const [exps, setExps] = useState<Exp[]>([]); const [dues, setDues] = useState<Due[]>([])
  const [pay, setPay] = useState<Record<string, string>>({})
  const [form, setForm] = useState<typeof blank | null>(null)
  const [err, setErr] = useState('')
  const [recent, setRecent] = useState<{ amount: number; paid_at: string }[]>([])
  const [inc, setInc] = useState<{ description: string; amount: string; method: string; date: string } | null>(null)
  const [s, e] = monthRange(`${month}-01`)

  const load = useCallback(async () => {
    const [t, x, d] = await Promise.all([
      supabase.from('transactions').select('id,amount,method,paid_at,description,appointments(services(name))').gte('paid_at', at(s).toISOString()).lt('paid_at', at(e).toISOString()).order('paid_at', { ascending: false }),
      supabase.from('expenses').select('*').gte('spent_on', s).lt('spent_on', e).order('spent_on', { ascending: false }),
      supabase.from('appointments').select('id,starts_at,price,clients(full_name),services(name),transactions(id)').eq('status', 'completed').order('starts_at', { ascending: false }),
    ])
    setTxs((t.data ?? []) as unknown as Tx[])
    const rc = await supabase.from('transactions').select('amount,paid_at').gte('paid_at', at(addDays(today, -6)).toISOString()).lt('paid_at', at(addDays(today, 1)).toISOString())
    setRecent((rc.data ?? []) as { amount: number; paid_at: string }[]); setExps((x.data ?? []) as Exp[])
    setDues(((d.data ?? []) as unknown as Due[]).filter((a) => a.transactions.length === 0))
  }, [s, e, today])
  useEffect(() => { load() }, [load])

  const inMonth = txs.filter((t) => ymd(t.paid_at) >= s && ymd(t.paid_at) < e)
  const revenue = sum(inMonth), spent = sum(exps)
  const daily = Object.entries(group(inMonth, (t) => ymd(t.paid_at).slice(8))).sort().map(([dia, valor]) => ({ dia, valor }))
  const top = Object.entries(group(inMonth, (t) => (t.appointments ? t.appointments.services?.name ?? 'Sem serviço' : 'Receita avulsa'))).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([nome, valor]) => ({ nome, valor }))
  const methods = Object.entries(group(inMonth, (t) => METHOD[t.method]))

  async function receive(d: Due) {
    const { error } = await supabase.from('transactions').insert({ professional_id: session!.user.id, appointment_id: d.id, amount: d.price, method: pay[d.id] ?? 'pix' })
    if (error && error.code !== '23505') return alert('Não foi possível registrar o pagamento.')
    load()
  }
  async function addExpense(ev: FormEvent) {
    ev.preventDefault()
    const { error } = await supabase.from('expenses').insert({ ...form, amount: Number(form!.amount), professional_id: session!.user.id })
    if (error) return setErr('Não foi possível salvar a despesa.')
    setForm(null); load()
  }
  async function delExpense(id: string) { if (confirm('Excluir esta despesa?')) { await supabase.from('expenses').delete().eq('id', id); load() } }

  const rolling = rollingTotals(recent, today)
  async function addIncome(ev: FormEvent) {
    ev.preventDefault()
    const { error } = await supabase.from('transactions').insert({ professional_id: session!.user.id, description: inc!.description.trim(), amount: Number(inc!.amount), method: inc!.method, paid_at: at(inc!.date, '12:00').toISOString() })
    if (error) return setErr('Não foi possível salvar a receita.')
    setInc(null); load()
  }
  const card = (k: string, v: number, tone = '') => <div className="card !p-4"><p className="text-xs">{k}</p><p className={`font-display text-2xl ${tone}`}>{brl(v)}</p></div>
  return (
    <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      <header className="flex items-center justify-between gap-2"><h1 className="text-3xl">Finanças</h1>
        <div className="flex gap-2"><input aria-label="Mês" type="month" className="input !w-auto" value={month} onChange={(ev) => ev.target.value && setMonth(ev.target.value)} />
          <button className="btn gap-1" onClick={() => { setErr(''); setForm(blank) }}><Plus size={16} />Despesa</button><button className="btn-ghost gap-1" onClick={() => { setErr(''); setInc({ description: '', amount: '', method: 'pix', date: today }) }}><Plus size={16} />Receita</button></div></header>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {card('Hoje', rolling.today)}{card('Últimos 7 dias', rolling.week)}
        {card('Faturamento do mês', revenue)}{card('Despesas', spent)}{card('Lucro estimado', profit(revenue, spent), profit(revenue, spent) < 0 ? 'text-red-800' : 'text-rosewood')}</div>
      <section className="card"><h2 className="mb-2 text-lg">Receita por dia</h2>
        {daily.length === 0 ? <p className="text-sm">Nenhum pagamento registrado neste mês.</p> : (
          <div className="h-52"><ResponsiveContainer><BarChart data={daily}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="dia" fontSize={12} /><YAxis fontSize={12} width={44} /><Tooltip formatter={(v) => brl(Number(v))} /><Bar dataKey="valor" fill="#A25C73" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>)}</section>
      {top.length > 0 && <section className="card"><h2 className="mb-2 text-lg">Serviços mais rentáveis</h2>
        <div className="h-48"><ResponsiveContainer><BarChart data={top} layout="vertical"><XAxis type="number" hide /><YAxis type="category" dataKey="nome" width={110} fontSize={12} /><Tooltip formatter={(v) => brl(Number(v))} /><Bar dataKey="valor" fill="#C98598" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer></div>
        <p className="mt-2 text-sm">{methods.map(([m, v]) => `${m}: ${brl(v)}`).join(' · ')}</p></section>}
      <section className="card"><h2 className="mb-2 text-lg">A receber</h2>
        {dues.length === 0 && <p className="text-sm">Nenhum atendimento concluído sem pagamento registrado.</p>}
        <ul className="divide-y divide-nude text-sm">{dues.map((d) => (<li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span>{d.clients?.full_name} · {d.services?.name} · {dt(d.starts_at)} · <b>{brl(Number(d.price))}</b></span>
          <span className="flex gap-2"><select aria-label="Forma de pagamento" className="input !w-auto !py-1.5" value={pay[d.id] ?? 'pix'} onChange={(ev) => setPay({ ...pay, [d.id]: ev.target.value })}>{Object.entries(METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <button className="btn" onClick={() => receive(d)}>Receber</button></span></li>))}</ul></section>
      <section className="card"><h2 className="mb-2 text-lg">Despesas do mês</h2>
        {exps.length === 0 && <p className="text-sm">Nenhuma despesa registrada.</p>}
        <ul className="divide-y divide-nude text-sm">{exps.map((x) => (<li key={x.id} className="flex items-center justify-between py-2"><span>{dt(x.spent_on + 'T12:00:00Z')} · {x.description} · {CAT[x.category]}</span>
          <span className="flex items-center gap-2">{brl(Number(x.amount))}<button aria-label="Excluir despesa" onClick={() => delExpense(x.id)}><Trash2 size={16} /></button></span></li>))}</ul></section>
      {inMonth.some((t) => !t.appointments) && <section className="card"><h2 className="mb-2 text-lg">Receitas avulsas</h2><ul className="divide-y divide-nude text-sm">{inMonth.filter((t) => !t.appointments).map((t) => (<li key={t.id} className="flex items-center justify-between py-2"><span>{dt(t.paid_at)} · {t.description} · {METHOD[t.method]}</span><span className="flex items-center gap-2">{brl(Number(t.amount))}<button aria-label="Excluir receita" onClick={async () => { if (confirm('Excluir esta receita?')) { await supabase.from('transactions').delete().eq('id', t.id); load() } }}><Trash2 size={16} /></button></span></li>))}</ul></section>}
      {inc && (<Modal title="Nova receita avulsa" onClose={() => setInc(null)}><form onSubmit={addIncome} className="space-y-3">
        <Field label="Descrição (ex.: venda de esmalte)" required value={inc.description} onChange={(ev) => setInc({ ...inc, description: ev.target.value })} />
        <Field label="Valor (R$)" type="number" min="0.01" step="0.01" required value={inc.amount} onChange={(ev) => setInc({ ...inc, amount: ev.target.value })} />
        <label className="block text-sm"><span className="mb-1 block">Forma de pagamento</span><select className="input" value={inc.method} onChange={(ev) => setInc({ ...inc, method: ev.target.value })}>{Object.entries(METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <Field label="Data do recebimento" type="date" required value={inc.date} onChange={(ev) => setInc({ ...inc, date: ev.target.value })} />
        {err && <p role="alert" className="text-sm text-red-800">{err}</p>}<button className="btn w-full">Salvar receita</button></form></Modal>)}
      {form && (<Modal title="Nova despesa" onClose={() => setForm(null)}><form onSubmit={addExpense} className="space-y-3">
        <Field label="Descrição" required value={form.description} onChange={(ev) => setForm({ ...form, description: ev.target.value })} />
        <label className="block text-sm"><span className="mb-1 block">Categoria</span><select className="input" value={form.category} onChange={(ev) => setForm({ ...form, category: ev.target.value })}>{Object.entries(CAT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <Field label="Valor (R$)" type="number" min="0.01" step="0.01" required value={form.amount} onChange={(ev) => setForm({ ...form, amount: ev.target.value })} />
        <Field label="Data" type="date" required value={form.spent_on} onChange={(ev) => setForm({ ...form, spent_on: ev.target.value })} />
        {err && <p role="alert" className="text-sm text-red-800">{err}</p>}<button className="btn w-full">Salvar despesa</button></form></Modal>)}
    </main>
  )
}
