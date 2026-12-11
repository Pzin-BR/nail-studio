export function validatePassword(pw: string, confirm: string): string | null {
  if (pw.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.'
  if (pw !== confirm) return 'As senhas não coincidem.'
  return null
}
export const normalizePhone = (p: string) => p.replace(/\D/g, '')
export const isValidPhone = (p: string) => { const n = normalizePhone(p).length; return n >= 10 && n <= 13 }
