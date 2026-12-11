import { supabase, TZ } from './supabase'

export const ymd = (d: Date | string) => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ })
// America/Sao_Paulo está em UTC-3 o ano todo (sem horário de verão desde 2019).
export const at = (date: string, time = '00:00') => new Date(`${date}T${time}:00-03:00`)
export const addDays = (date: string, n: number) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
export const monthRange = (date: string): [string, string] => {
  const s = date.slice(0, 8) + '01'; const n = new Date(`${s}T12:00:00Z`); n.setUTCMonth(n.getUTCMonth() + 1)
  return [s, n.toISOString().slice(0, 10)]
}
export const hm = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: TZ })
export const dt = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: TZ })
export const waLink = (phone: string, text: string) => {
  const d = phone.replace(/\D/g, '')
  return `https://wa.me/${d.length <= 11 ? '55' + d : d}?text=${encodeURIComponent(text)}`
}
export async function uploadMedia(uid: string, file: File, folder: string) {
  if (!file.type.startsWith('image/') || file.size > 5_000_000) throw new Error('Envie uma imagem de até 5 MB.')
  const path = `${uid}/${folder}/${Date.now()}-${file.name.replace(/[^\w.-]/g, '_')}`
  const { error } = await supabase.storage.from('media').upload(path, file)
  if (error) throw error
  return supabase.storage.from('media').getPublicUrl(path).data.publicUrl
}
