import { useCallback, useEffect, useState } from 'react'
import { supabase, brl, TZ } from '../../lib/supabase'
import ServicesPanel from '../../components/services/ServicesPanel'

type Appt = { id: string; starts_at: string; status: 'pending' | 'confirmed'; services: { name: string } | null; clients: { full_name: string; phone: string } | null }

const LABEL = { pending: 'Pendente', confirmed: 'Confirmado' }
const TONE = { pending: 'bg-nude text-cocoa', confirmed: 'bg-blush text-rosewood' }
const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ })

// Link oficial do WhatsApp com mensagem pronta (sem envio automático).
function waLink(phone: string, text: string) {
  const d = phone.replace(/\D/g, '')
  return `https://wa.me/${d.length <= 11 ? '55' + d : d}?text=${encodeURIComponent(text)}`
}

export default function Dashboard() {
  const [studio, setStudio] = useState<{ slug: string; studio_name: string } | null>(null)
  const [appts, setAppts] = useState<Appt[]>([])
  const [stats, setStats] = useState({ clients: 0, month: 0, pending: 0 })
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
    const [p, a, c, t, pend] = await Promise.all([
      supabase.from('profiles').select('slug,studio_name').single(),
      supabase.from('appointments').select('id,starts_at,status,services(name),clients(full_name,phone)').gte('starts_at', now.toISOString()).in('status', ['pending', 'confirmed']).order('starts_at').limit(15),
      supabase.from('clients').select('id', { count: 'exact', head: true }),
      supabase.from('transactions').select('amount').gte('paid_at', monthStart),
      supabase.from('appointments').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
    ])
    setStudio(p.data)
    setAppts((a.data ?? []) as unknown as Appt[])
    setStats({ clients: c.count ?? 0, pending: pend.count ?? 0, month: (t.data ?? []).reduce((s: number, r: { amount: number }) => s + Number(r.amount), 0) })
  }, [])
  useEffect(() => { load() }, [load])

  async function setStatus(id: string, status: string) {
    await supabase.from('appointments').update({ status }).eq('id', id)
    load()
  }
  const link = studio ? `${window.location.origin}/agendar/${studio.slug}` : ''

  return (
    <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      <header className="flex items-center justify-between">
        <h1 className="text-3xl">{studio?.studio_name ?? 'Carregando…'}</h1>
        <button className="btn-ghost" onClick={() => supabase.auth.signOut()}>Sair</button>
      </header>

      <div className="grid grid-cols-3 gap-3 text-center">
        {[['Pendentes', String(stats.pending)], ['Clientes', String(stats.clients)], ['Mês', brl(stats.month)]].map(([k, v]) => (
          <div key={k} className="card !p-4"><p className="font-display text-2xl">{v}</p><p className="text-xs">{k}</p></div>
        ))}
      </div>

      <section className="card">
        <h2 className="mb-1 text-xl">Seu link de agendamento</h2>
        <p className="mb-3 break-all text-sm">{link}</p>
        <button className="btn" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000) }}>
          {copied ? 'Link copiado' : 'Copiar link'}
        </button>
      </section>

      <section className="card">
        <h2 className="mb-3 text-xl">Próximos atendimentos</h2>
        {appts.length === 0 && <p className="text-sm">Nenhum atendimento à frente. Compartilhe seu link para receber agendamentos.</p>}
        <ul className="divide-y divide-nude">
          {appts.map((a) => (
            <li key={a.id} className="space-y-2 py-3 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{a.clients?.full_name} · {a.services?.name}</p>
                  <p>{when(a.starts_at)}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs ${TONE[a.status]}`}>{LABEL[a.status]}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {a.status === 'pending' && <button className="btn" onClick={() => setStatus(a.id, 'confirmed')}>Confirmar</button>}
                {a.clients && (
                  <a className="btn-ghost" target="_blank" rel="noreferrer" href={waLink(a.clients.phone, `Olá, ${a.clients.full_name}! Seu horário de ${a.services?.name} está marcado para ${when(a.starts_at)}. Posso confirmar?`)}>WhatsApp</a>
                )}
                <button className="btn-ghost" onClick={() => { if (confirm('Cancelar este atendimento?')) setStatus(a.id, 'cancelled') }}>Cancelar</button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <ServicesPanel />
    </main>
  )
}
