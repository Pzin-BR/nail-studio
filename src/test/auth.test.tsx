import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AuthPage from '../pages/auth/AuthPage'
import ResetPasswordPage from '../pages/auth/ResetPasswordPage'

const { signIn, updateUser, ctx } = vi.hoisted(() => ({ signIn: vi.fn(), updateUser: vi.fn(), ctx: { value: {} as Record<string, unknown> } }))
vi.mock('../lib/supabase', () => ({ supabase: { auth: { signInWithPassword: signIn, updateUser } } }))
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ctx.value }))
const type = (ph: string | RegExp, value: string) => fireEvent.change(screen.getByPlaceholderText(ph), { target: { value } })

describe('login', () => {
  beforeEach(() => { ctx.value = { session: null, loading: false, recovery: false, clearRecovery: vi.fn() } })
  it('envia as credenciais e mostra erro amigável', async () => {
    signIn.mockResolvedValue({ error: { message: 'Invalid login credentials' } })
    render(<MemoryRouter><AuthPage /></MemoryRouter>)
    type('E-mail', 'a@b.com'); type(/Senha/, 'senha-errada')
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('E-mail ou senha incorretos.')).toBeTruthy()
    expect(signIn).toHaveBeenCalledWith({ email: 'a@b.com', password: 'senha-errada' })
  })
})
describe('redefinição de senha', () => {
  beforeEach(() => { updateUser.mockReset(); ctx.value = { session: { user: { id: 'u' } }, loading: false, recovery: true, clearRecovery: vi.fn() } })
  it('recusa senhas diferentes sem chamar o Supabase', async () => {
    render(<MemoryRouter><ResetPasswordPage /></MemoryRouter>)
    type('Nova senha', '12345678'); type('Confirme a nova senha', '87654321')
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }))
    expect(await screen.findByText('As senhas não coincidem.')).toBeTruthy()
    expect(updateUser).not.toHaveBeenCalled()
  })
  it('atualiza a senha quando válida', async () => {
    updateUser.mockResolvedValue({ error: null })
    render(<MemoryRouter><ResetPasswordPage /></MemoryRouter>)
    type('Nova senha', '12345678'); type('Confirme a nova senha', '12345678')
    fireEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }))
    expect(await screen.findByText(/Senha atualizada/)).toBeTruthy()
    expect(updateUser).toHaveBeenCalledWith({ password: '12345678' })
  })
  it('sem sessão de recuperação mostra link inválido', () => {
    ctx.value = { session: null, loading: false, recovery: false, clearRecovery: vi.fn() }
    render(<MemoryRouter><ResetPasswordPage /></MemoryRouter>)
    expect(screen.getByText(/inválido ou expirou/)).toBeTruthy()
  })
})
