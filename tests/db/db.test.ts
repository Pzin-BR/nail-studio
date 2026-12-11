// @vitest-environment node
// Integração com o banco real. Roda só com DATABASE_URL definido (Supabase local ou projeto de TESTES). Sem ele: "skipped".
import { randomUUID } from 'node:crypto'
import { Pool, type PoolClient } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const url = process.env.DATABASE_URL
type Role = 'anon' | 'authenticated' | 'service_role'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe.skipIf(!url)('banco: RLS, integridade, concorrência e anti-abuso', () => {
  const pool = new Pool({ connectionString: url, max: 12 })
  const A = randomUUID(), B = randomUUID(), slugA = `ta-${A.slice(0, 8)}`
  let svcA = '', cliA = '', svcB = '', apptId = ''
  const day = (() => { const d = new Date(); d.setDate(d.getDate() + 8); while (d.getDay() !== 1) d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10) })()

  async function open(role: Role, uid: string | null) {   // sessão independente, com transação aberta
    const c = await pool.connect()
    await c.query('begin'); await c.query(`set local role ${role}`)
    await c.query("select set_config('request.jwt.claim.sub', $1, true), set_config('request.jwt.claims', $2, true)", [uid ?? '', JSON.stringify({ sub: uid, role })])
    return c
  }
  async function as<T>(role: Role, uid: string | null, fn: (c: PoolClient) => Promise<T>): Promise<T> {
    const c = await open(role, uid)
    try { const r = await fn(c); await c.query('commit'); return r } catch (e) { await c.query('rollback'); throw e } finally { c.release() }
  }
  const slots = (svc: string) => as('anon', null, (c) => c.query('select slot from get_available_slots($1, $2, $3)', [slugA, svc, day])).then((r) => r.rows.map((x) => x.slot as Date))
  const book = (slot: Date, phone: string) => as('service_role', null, (c) => c.query('select create_public_booking($1,$2,$3,$4,$5,null)', [slugA, svcA, slot.toISOString(), 'Cliente Teste', phone]))
  const insAppt = (c: PoolClient, at: Date | string) => c.query("insert into appointments (professional_id, client_id, service_id, starts_at, ends_at, price, status) values ($1,$2,$3,$4::timestamptz,$4::timestamptz + interval '1 hour',100,'pending') returning id", [A, cliA, svcA, at])
  const outcome = (p: Promise<unknown>) => p.then(() => ({ ok: true, msg: '' }), (e) => ({ ok: false, msg: String(e), code: (e as { code?: string }).code }))

  beforeAll(async () => {
    for (const [id, slug] of [[A, slugA], [B, `tb-${B.slice(0, 8)}`]]) await pool.query('insert into auth.users (id, raw_user_meta_data) values ($1, $2)', [id, { slug, studio_name: 'Estúdio ' + slug }])
    svcA = (await as('authenticated', A, (c) => c.query("insert into services (professional_id, name, price, duration_min) values ($1,'Gel',100,60) returning id", [A]))).rows[0].id
    cliA = (await as('authenticated', A, (c) => c.query("insert into clients (professional_id, full_name, phone) values ($1,'Cliente A','53999990001') returning id", [A]))).rows[0].id
    svcB = (await as('authenticated', B, (c) => c.query("insert into services (professional_id, name, price, duration_min) values ($1,'Fibra',150,90) returning id", [B]))).rows[0].id
  })
  afterAll(async () => {
    await pool.query('delete from transactions where professional_id = any($1)', [[A, B]])
    await pool.query('delete from appointments where professional_id = any($1)', [[A, B]])
    await pool.query('delete from auth.users where id = any($1)', [[A, B]]); await pool.end()
  })

  it('RLS: B não vê nem altera dados de A', async () => {
    expect((await as('authenticated', B, (c) => c.query('select 1 from services where id = $1', [svcA]))).rowCount).toBe(0)
    expect((await as('authenticated', B, (c) => c.query('select 1 from clients where id = $1', [cliA]))).rowCount).toBe(0)
    expect((await as('authenticated', B, (c) => c.query("update services set name = 'invadido' where id = $1", [svcA]))).rowCount).toBe(0)
    expect((await as('authenticated', B, (c) => c.query('select 1 from profiles'))).rowCount).toBe(1)
  })
  it('anon não lê tabelas privadas', async () => {
    const r = await as('anon', null, (c) => c.query('select 1 from clients')).catch(() => ({ rowCount: 0 }))
    expect(r.rowCount).toBe(0)
  })
  it('B não consegue referenciar cliente/serviço de A', async () => {
    const q = (prof: string, cli: string, svc: string) => (c: PoolClient) => c.query("insert into appointments (professional_id, client_id, service_id, starts_at, ends_at, price) values ($1,$2,$3,now() + interval '30 days', now() + interval '30 days 1 hour', 10)", [prof, cli, svc])
    await expect(as('authenticated', B, q(B, cliA, svcB))).rejects.toThrow(/cross_professional_reference/)
    await expect(as('authenticated', B, q(A, cliA, svcA))).rejects.toThrow()   // RLS: professional_id de outra pessoa
  })
  it('banco recusa agendamentos sobrepostos (sequencial)', async () => {
    const ins = (a: string) => as('authenticated', A, (c) => insAppt(c, a))
    apptId = (await ins('2031-03-03T13:00:00Z')).rows[0].id
    await expect(ins('2031-03-03T13:30:00Z')).rejects.toMatchObject({ code: '23P01' })
    await expect(ins('2031-03-03T14:00:00Z')).resolves.toBeTruthy()   // encostar no fim é permitido
  })
  it('pagamento duplicado e receita avulsa inválida são recusados', async () => {
    const pay = () => as('authenticated', A, (c) => c.query("insert into transactions (professional_id, appointment_id, amount, method) values ($1,$2,100,'pix')", [A, apptId]))
    await pay(); await expect(pay()).rejects.toMatchObject({ code: '23505' })
    await expect(as('authenticated', A, (c) => c.query("insert into transactions (professional_id, amount, method) values ($1,50,'cash')", [A]))).rejects.toMatchObject({ code: '23514' })
    await expect(as('authenticated', A, (c) => c.query("insert into transactions (professional_id, description, amount, method) values ($1,'Venda de esmalte',50,'cash')", [A]))).resolves.toBeTruthy()
  })
  it('reserva pública: anon não chama direto; horário reservado some da lista', async () => {
    await expect(as('anon', null, (c) => c.query('select create_public_booking($1,$2,now(),$3,$4,null)', [slugA, svcA, 'X Y', '53999990002']))).rejects.toMatchObject({ code: '42501' })
    const before = await slots(svcA); expect(before.length).toBeGreaterThan(5)
    await book(before[0], '53999990003')
    expect((await slots(svcA)).map(String)).not.toContain(String(before[0]))
    await expect(book(before[0], '53999990004')).rejects.toThrow(/slot_unavailable/)
  })

  it('CORRIDA 1: duas sessões consultam a disponibilidade, depois inserem; a segunda bloqueia e perde com 23P01', async () => {
    const target = (await slots(svcA))[3]
    const s1 = await open('service_role', null), s2 = await open('service_role', null)
    try {
      const free = async (c: PoolClient) => {   // a página pública consulta a disponibilidade como anon; depois a sessão volta ao papel que insere
        await c.query('set local role anon'); const r = await c.query('select slot from get_available_slots($1,$2,$3)', [slugA, svcA, day]); await c.query('set local role service_role'); return r
      }
      const [a1, a2] = await Promise.all([free(s1), free(s2)])
      expect(a1.rows.map((r) => String(r.slot))).toContain(String(target))   // as duas viram o horário livre
      expect(a2.rows.map((r) => String(r.slot))).toContain(String(target))
      await insAppt(s1, target)                                                // s1 insere (ainda sem commit)
      let settled = false
      const p2 = outcome(insAppt(s2, target)); p2.then(() => { settled = true })
      await sleep(500)
      expect(settled, 's2 deveria ficar bloqueada esperando a s1').toBe(false)
      await s1.query('commit')
      const r2 = await p2
      expect(r2).toMatchObject({ ok: false, code: '23P01' })
    } finally { await s1.query('rollback').catch(() => {}); await s2.query('rollback').catch(() => {}); s1.release(); s2.release() }
    expect((await pool.query('select count(*)::int n from appointments where professional_id = $1 and starts_at = $2', [A, target])).rows[0].n).toBe(1)
  })
  it('CORRIDA 2: create_public_booking perde para uma reserva não confirmada e responde slot_unavailable', async () => {
    const target = (await slots(svcA))[4]
    const s1 = await open('service_role', null)
    try {
      await insAppt(s1, target)                                    // reserva em andamento, invisível para a checagem de disponibilidade
      let settled = false
      const p = outcome(book(target, '53999990011')); p.then(() => { settled = true })
      await sleep(500)
      expect(settled, 'a função deveria estar bloqueada no INSERT').toBe(false)
      await s1.query('commit')
      const r = await p
      expect(r.ok).toBe(false); expect(r.msg).toMatch(/slot_unavailable/)
    } finally { await s1.query('rollback').catch(() => {}); s1.release() }
  })
  it('carga: 10 reservas simultâneas no mesmo horário, só uma conclui', async () => {
    const target = (await slots(svcA))[6]
    const r = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => book(target, `5399999002${i}`)))
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
    r.filter((x) => x.status === 'rejected').forEach((x) => expect(String((x as PromiseRejectedResult).reason)).toMatch(/slot_unavailable/))
  })

  it('RATE LIMIT: 24 chamadas simultâneas do mesmo IP → exatamente 5 autorizadas, 19 recusadas, bloqueadas não são gravadas', async () => {
    const h = randomUUID()
    const res = await Promise.all(Array.from({ length: 24 }, () => as('service_role', null, (c) => c.query('select register_booking_attempt($1) ok', [h])).then((r) => r.rows[0].ok as boolean)))
    expect(res.filter(Boolean)).toHaveLength(5)
    expect(res.filter((x) => !x)).toHaveLength(19)
    expect((await pool.query('select count(*)::int n from booking_attempts where ip_hash = $1', [h])).rows[0].n).toBe(5)
  })
  it('booking_attempts continua privada e tem índice em created_at', async () => {
    expect((await pool.query("select relrowsecurity r from pg_class where relname = 'booking_attempts'")).rows[0].r).toBe(true)
    for (const role of ['anon', 'authenticated'] as Role[]) expect((await as(role, A, (c) => c.query('select 1 from booking_attempts')).catch(() => ({ rowCount: 0 }))).rowCount).toBe(0)
    await expect(as('authenticated', A, (c) => c.query("select register_booking_attempt('x')"))).rejects.toMatchObject({ code: '42501' })
    expect((await pool.query("select 1 from pg_indexes where indexname = 'booking_attempts_created_at_idx'")).rowCount).toBe(1)
  })
})
