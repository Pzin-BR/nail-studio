import { useEffect, useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { supabase, brl, TZ } from '../../lib/supabase'
import Turnstile from '../../components/ui/Turnstile'

type Service = { id: string; name: string; description: string | null; price: number; duration_min: number }
type Studio = { studio_name: string; owner_name: string | null; avatar_url: string | null; bio: string | null; city: string | null; state: string | null; instagram: string | null; cancellation_policy: string | null; services: Service[]; portfolio: { url: string; caption: string | null }[] }

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: TZ })
const MSG: Record<string, string> = { slot_unavailable: 'Esse horário acabou de ser reservado. Escolha outro.', rate_limited: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.', captcha_failed: 'Não foi possível validar a verificação de segurança. Tente de novo.', captcha_unavailable: 'A verificação de segurança está indisponível. Tente em instantes.', unavailable: 'Serviço temporariamente indisponível. Tente em instantes.', invalid_request: 'Confira nome, telefone e horário.', not_found: 'Serviço indisponível. Atualize a página.' }
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ })

export default function BookingPage() {
  const { slug = '' } = useParams()
  const [studio, setStudio] = useState<Studio | null>(null)
  const [missing, setMissing] = useState(false)
  const [service, setService] = useState<Service | null>(null)
  const [date, setDate] = useState('')
  const [slots, setSlots] = useState<string[]>([])
  const [slot, setSlot] = useState('')
  const [tick, setTick] = useState(0)
  const [token, setToken] = useState('')
  const [tk, setTk] = useState(0)
  const [f, setF] = useState({ name: '', phone: '', notes: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<{ starts_at: string; status: string } | null>(null)

  useEffect(() => {
    supabase.rpc('get_public_studio', { p_slug: slug }).then(({ data }) => (data ? setStudio(data as Studio) : setMissing(true)))
  }, [slug])

  useEffect(() => {
    setSlot(''); setSlots([])
    if (!service || !date) return
    supabase.rpc('get_available_slots', { p_slug: slug, p_service_id: service.id, p_date: date })
      .then(({ data }) => setSlots(((data ?? []) as { slot: string }[]).map((r) => r.slot)))
  }, [service, date, slug, tick])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!service || !slot) return
    setBusy(true); setError('')
    const { data, error } = await supabase.functions.invoke('public-booking', {
      body: { slug, service_id: service.id, starts_at: slot, name: f.name, phone: f.phone, notes: f.notes || null, token },
    })
    setBusy(false)
    if (error) {
      const code = (await (error as { context?: Response }).context?.json().catch(() => null))?.error
      setError(MSG[code] ?? 'Não foi possível agendar. Confira nome e telefone (com DDD).')
      setTick((t) => t + 1); setTk((t) => t + 1)
      return
    }
    setDone(data as { starts_at: string; status: string })
  }

  if (missing) return <p className="p-10 text-center">Estúdio não encontrado. Confira o link com a profissional.</p>
  if (!studio) return <p className="p-10 text-center text-sm">Carregando…</p>

  if (done) return (
    <main className="mx-auto max-w-md px-5 py-16 text-center">
      <h1 className="mb-3 text-3xl">{done.status === 'confirmed' ? 'Horário confirmado' : 'Pedido enviado'}</h1>
      <div className="card space-y-1 text-sm">
        <p className="font-medium">{service?.name}</p>
        <p>{new Date(done.starts_at).toLocaleString('pt-BR', { dateStyle: 'full', timeStyle: 'short', timeZone: TZ })}</p>
        <p>{studio.studio_name}</p>
        {done.status === 'pending' && <p className="pt-2">A profissional vai confirmar o seu horário em breve.</p>}
      </div>
    </main>
  )

  return (
    <main className="mx-auto max-w-xl px-4 pb-16">
      <header className="-mx-4 mb-6 bg-blush px-6 pb-8 pt-12">
        {studio.avatar_url && <img src={studio.avatar_url} alt="" className="mb-3 h-20 w-20 rounded-full object-cover" />}
        <h1 className="text-5xl leading-tight">{studio.studio_name}</h1>
        <p className="mt-2 text-sm">{[studio.owner_name, studio.city && `${studio.city}${studio.state ? ` - ${studio.state}` : ''}`].filter(Boolean).join(' · ')}</p>
        {studio.bio && <p className="mt-3 max-w-prose text-sm">{studio.bio}</p>}
      </header>

      {studio.portfolio.length > 0 && (
        <div className="mb-6 flex gap-2 overflow-x-auto pb-1">
          {studio.portfolio.map((p) => <img key={p.url} src={p.url} alt={p.caption ?? 'Trabalho da profissional'} className="h-32 w-32 flex-none rounded-2xl object-cover" />)}
        </div>
      )}

      <h2 className="mb-2 text-xl">Escolha o serviço</h2>
      {studio.services.length === 0 && <p className="text-sm">Esta profissional ainda não publicou serviços.</p>}
      <div className="space-y-2">
        {studio.services.map((s) => (
          <button key={s.id} onClick={() => setService(s)} aria-pressed={service?.id === s.id}
            className={`card w-full text-left transition ${service?.id === s.id ? 'ring-2 ring-rosewood' : ''}`}>
            <span className="flex justify-between font-medium"><span>{s.name}</span><span>{brl(Number(s.price))}</span></span>
            <span className="text-sm">{s.duration_min} min{s.description ? ` · ${s.description}` : ''}</span>
          </button>
        ))}
      </div>

      {service && (
        <section className="mt-6">
          <h2 className="mb-2 text-xl">Escolha o dia</h2>
          <input className="input" type="date" min={today()} value={date} onChange={(e) => setDate(e.target.value)} />
          {date && slots.length === 0 && <p className="mt-3 text-sm">Sem horários neste dia. Tente outra data.</p>}
          <div className="mt-3 grid grid-cols-4 gap-2">
            {slots.map((s) => (
              <button key={s} onClick={() => setSlot(s)} aria-pressed={slot === s}
                className={`rounded-xl border px-2 py-2 text-sm transition ${slot === s ? 'border-rosewood bg-rosewood text-white' : 'border-nude bg-white hover:bg-nude/50'}`}>{hhmm(s)}</button>
            ))}
          </div>
        </section>
      )}

      {slot && (
        <form onSubmit={submit} className="card mt-6 space-y-3">
          <h2 className="text-xl">Seus dados</h2>
          <input className="input" placeholder="Seu nome" required minLength={2} maxLength={100} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <input className="input" type="tel" inputMode="tel" placeholder="WhatsApp com DDD" required value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          <textarea className="input" rows={2} maxLength={500} placeholder="Observações (opcional)" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
          <Turnstile onToken={setToken} resetKey={tk} />
          <button className="btn w-full" disabled={busy || !token}>{busy ? 'Agendando…' : 'Confirmar agendamento'}</button>
          {studio.cancellation_policy && <p className="text-xs">{studio.cancellation_policy}</p>}
        </form>
      )}
    </main>
  )
}
