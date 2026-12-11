import { addDays, at, monthRange, waLink, ymd } from '../lib/util'
import { group, profit, rollingTotals, sum } from '../lib/finance'
import { isValidPhone, validatePassword } from '../lib/validation'

vi.mock('../lib/supabase', () => ({ supabase: {}, TZ: 'America/Sao_Paulo' }))

describe('datas (America/Sao_Paulo)', () => {
  it('soma dias atravessando mês e ano', () => { expect(addDays('2026-12-31', 1)).toBe('2027-01-01'); expect(addDays('2026-03-01', -1)).toBe('2026-02-28') })
  it('intervalo do mês termina no 1º dia do mês seguinte', () => { expect(monthRange('2026-12-15')).toEqual(['2026-12-01', '2027-01-01']) })
  it('09:30 em São Paulo é 12:30 UTC', () => { expect(at('2026-12-10', '09:30').toISOString()).toBe('2026-12-10T12:30:00.000Z') })
  it('22h em São Paulo ainda é o dia anterior em UTC', () => { expect(ymd('2026-12-11T01:00:00Z')).toBe('2026-12-10') })
})
describe('WhatsApp', () => {
  it('adiciona o 55 quando falta e não duplica', () => {
    expect(waLink('(53) 99999-1234', 'Oi')).toBe('https://wa.me/5553999991234?text=Oi')
    expect(waLink('5553999991234', 'Oi')).toContain('wa.me/5553999991234')
  })
})
describe('cálculos financeiros', () => {
  it('soma sem erro de ponto flutuante', () => { expect(sum([{ amount: 0.1 }, { amount: 0.2 }])).toBe(0.3) })
  it('agrupa por chave', () => { expect(group([{ amount: 10, k: 'a' }, { amount: 5, k: 'a' }, { amount: 1, k: 'b' }], (x) => x.k)).toEqual({ a: 15, b: 1 }) })
  it('lucro pode ser negativo', () => { expect(profit(100, 130.5)).toBe(-30.5) })
})
describe('validações', () => {
  it('senha curta ou diferente é recusada', () => {
    expect(validatePassword('1234567', '1234567')).toMatch(/8 caracteres/)
    expect(validatePassword('12345678', '87654321')).toBe('As senhas não coincidem.')
    expect(validatePassword('12345678', '12345678')).toBeNull()
  })
  it('telefone exige DDD', () => { expect(isValidPhone('99999-1234')).toBe(false); expect(isValidPhone('(53) 99999-1234')).toBe(true) })
})

describe('indicadores de hoje e últimos 7 dias', () => {
  const tx = (paid_at: string, amount: number) => ({ paid_at, amount })
  it('janela inclui hoje-6, exclui hoje-7 e respeita o fuso de São Paulo', () => {
    const r = rollingTotals([tx('2026-12-10T15:00:00Z', 10), tx('2026-12-04T15:00:00Z', 20), tx('2026-12-03T15:00:00Z', 40), tx('2026-12-11T01:00:00Z', 5)], '2026-12-10')
    expect(r).toEqual({ today: 15, week: 35 })
  })
})
