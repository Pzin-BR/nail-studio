import { clientIp, hostnameAllowed, isAllowedOrigin, parseOrigins, validateInput } from '../../supabase/functions/public-booking/logic'

const now = Date.parse('2026-12-10T12:00:00Z')
const ok = { slug: 'ana-nails', service_id: '123e4567-e89b-12d3-a456-426614174000', starts_at: '2026-12-14T13:00:00Z', name: ' Maria ', phone: '(53) 99999-1234', notes: '', token: 'tok' }
const h = (o: Record<string, string>) => ({ get: (n: string) => o[n] ?? null })

describe('validação da entrada da Edge Function', () => {
  it('aceita e normaliza', () => { expect(validateInput(ok, now)).toMatchObject({ ok: true, value: { name: 'Maria', phone: '53999991234', notes: null } }) })
  it.each([
    ['corpo vazio', null], ['slug com maiúscula', { ...ok, slug: 'Ana' }], ['service_id inválido', { ...ok, service_id: '1; drop table' }],
    ['telefone curto', { ...ok, phone: '9999-1234' }], ['horário no passado', { ...ok, starts_at: '2026-12-01T10:00:00Z' }], ['data inválida', { ...ok, starts_at: 'amanhã' }],
    ['nome de 1 letra', { ...ok, name: 'A' }], ['observação enorme', { ...ok, notes: 'x'.repeat(501) }], ['sem token', { ...ok, token: '' }], ['tipos errados', { ...ok, name: 123 }],
  ])('recusa: %s', (_n, body) => { expect(validateInput(body, now).ok).toBe(false) })
})
describe('origem e hostname', () => {
  it('lista de origens ignora curinga e lixo', () => { expect(parseOrigins('https://a.com, *, http://b.com/ ,lixo')).toEqual(['https://a.com', 'http://b.com']); expect(parseOrigins(undefined)).toEqual([]) })
  it('só aceita origem exata', () => { const l = ['https://a.com']; expect(isAllowedOrigin('https://a.com', l)).toBe(true); expect(isAllowedOrigin('https://a.com.evil.io', l)).toBe(false); expect(isAllowedOrigin(null, l)).toBe(false) })
  it('confere o hostname devolvido pela Cloudflare', () => { expect(hostnameAllowed('a.com', ['a.com'])).toBe(true); expect(hostnameAllowed('evil.com', ['a.com'])).toBe(false); expect(hostnameAllowed(undefined, ['a.com'])).toBe(false) })
})
describe('IP do cliente', () => {
  it('prefere cf-connecting-ip', () => { expect(clientIp(h({ 'cf-connecting-ip': '1.1.1.1', 'x-forwarded-for': '9.9.9.9' }))).toBe('1.1.1.1') })
  it('no x-forwarded-for usa a entrada mais à direita, não as forjáveis', () => { expect(clientIp(h({ 'x-forwarded-for': '6.6.6.6, 7.7.7.7, 2.2.2.2' }))).toBe('2.2.2.2') })
  it('sem cabeçalhos confiáveis devolve null', () => { expect(clientIp(h({}))).toBeNull() })
})
