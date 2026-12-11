// Lógica pura (sem APIs do Deno) da Edge Function, para poder ser testada com Vitest.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export type BookingInput = { slug: string; service_id: string; starts_at: string; name: string; phone: string; notes: string | null; token: string }

export function validateInput(b: unknown, now = Date.now()): { ok: true; value: BookingInput } | { ok: false } {
  if (!b || typeof b !== 'object') return { ok: false }
  const x = b as Record<string, unknown>
  const str = (v: unknown, min: number, max: number) => (typeof v === 'string' && v.trim().length >= min && v.length <= max ? v.trim() : null)
  const slug = str(x.slug, 3, 40), name = str(x.name, 2, 100), token = str(x.token, 1, 2048)
  const hasNotes = x.notes != null && x.notes !== ''
  const notes = hasNotes ? str(x.notes, 1, 500) : null
  const phone = typeof x.phone === 'string' ? x.phone.replace(/\D/g, '') : ''
  const t = typeof x.starts_at === 'string' ? Date.parse(x.starts_at) : NaN
  if (!slug || !/^[a-z0-9-]+$/.test(slug) || !name || !token || (hasNotes && notes === null)) return { ok: false }
  if (typeof x.service_id !== 'string' || !UUID.test(x.service_id) || phone.length < 10 || phone.length > 13 || Number.isNaN(t) || t < now) return { ok: false }
  return { ok: true, value: { slug, service_id: x.service_id, starts_at: new Date(t).toISOString(), name, phone, notes, token } }
}

export const parseOrigins = (env: string | undefined) => (env ?? '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter((o) => /^https?:\/\/[^*\s/]+$/.test(o))
export const isAllowedOrigin = (origin: string | null, allowed: string[]) => !!origin && allowed.includes(origin)
export const hostnameAllowed = (h: unknown, hosts: string[]) => typeof h === 'string' && hosts.includes(h)

// cf-connecting-ip é definido pela Cloudflare (o cliente não consegue forjar). No x-forwarded-for, só a entrada mais à direita
// (anexada pela infraestrutura) é confiável; as da esquerda podem ter sido enviadas pelo próprio cliente.
export function clientIp(h: { get(n: string): string | null }): string | null {
  const cf = h.get('cf-connecting-ip')?.trim()
  if (cf) return cf
  const xff = h.get('x-forwarded-for')?.split(',').map((s) => s.trim()).filter(Boolean)
  return xff?.length ? xff[xff.length - 1] : null
}
