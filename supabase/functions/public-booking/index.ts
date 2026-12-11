// Edge Function: origem permitida → validação de campos → limite por IP → Turnstile (token + hostname) → limite por telefone → reserva.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { clientIp, hostnameAllowed, isAllowedOrigin, parseOrigins, validateInput } from './logic.ts'

const origins = parseOrigins(Deno.env.get('ALLOWED_ORIGIN'))
const hosts = Deno.env.get('TURNSTILE_HOSTNAMES')?.split(',').map((s) => s.trim()).filter(Boolean) ?? origins.map((o) => new URL(o).hostname)

const cors = (o: string) => ({ 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' })
const reply = (body: unknown, status: number, o?: string) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...(o ? cors(o) : {}) } })
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((x) => x.toString(16).padStart(2, '0')).join('')

Deno.serve(async (req) => {
  const secret = Deno.env.get('TURNSTILE_SECRET_KEY')
  if (!secret || origins.length === 0) return reply({ error: 'server_misconfigured' }, 500)   // falha fechada, sem fallback '*'
  const origin = req.headers.get('origin')
  if (!isAllowedOrigin(origin, origins)) return reply({ error: 'forbidden_origin' }, 403)
  const o = origin!
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(o) })
  if (req.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405, o)

  const raw = await req.text()
  if (raw.length > 4096) return reply({ error: 'invalid_request' }, 413, o)
  let body: unknown
  try { body = JSON.parse(raw) } catch { return reply({ error: 'invalid_request' }, 400, o) }
  const input = validateInput(body)
  const ip = clientIp(req.headers)
  if (!input.ok || !ip) return reply({ error: 'invalid_request' }, 400, o)
  const v = input.value

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const allowed = async (key: string) => { const { data, error } = await db.rpc('register_booking_attempt', { p_ip_hash: await sha(key) }); return error ? null : data === true }

  const byIp = await allowed(`ip:${ip}`)
  if (byIp === null) return reply({ error: 'unavailable' }, 503, o)
  if (!byIp) return reply({ error: 'rate_limited' }, 429, o)

  let cf: { success?: boolean; hostname?: string } | null = null
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', body: new URLSearchParams({ secret, response: v.token, remoteip: ip }), signal: AbortSignal.timeout(5000),
    })
    if (!r.ok) throw new Error('turnstile_status')
    cf = await r.json()
  } catch { return reply({ error: 'captcha_unavailable' }, 503, o) }
  if (!cf?.success || !hostnameAllowed(cf.hostname, hosts)) return reply({ error: 'captcha_failed' }, 403, o)

  const byPhone = await allowed(`phone:${v.phone}`)   // após o captcha, para um anônimo não esgotar a cota de um telefone alheio
  if (byPhone === null) return reply({ error: 'unavailable' }, 503, o)
  if (!byPhone) return reply({ error: 'rate_limited' }, 429, o)

  const { data, error } = await db.rpc('create_public_booking', { p_slug: v.slug, p_service_id: v.service_id, p_starts_at: v.starts_at, p_name: v.name, p_phone: v.phone, p_notes: v.notes })
  if (error) {
    const m = error.message ?? ''
    if (m.includes('slot_unavailable')) return reply({ error: 'slot_unavailable' }, 409, o)
    if (m.includes('not_found')) return reply({ error: 'not_found' }, 404, o)
    if (m.includes('invalid_input')) return reply({ error: 'invalid_request' }, 400, o)
    console.error('booking_error', error.code)   // detalhes só no log do servidor
    return reply({ error: 'internal_error' }, 500, o)
  }
  return reply(data, 200, o)
})
