import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './contexts/AuthContext'
import Layout from './components/layout/Layout'

const AuthPage = lazy(() => import('./pages/auth/AuthPage'))
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage'))
const BookingPage = lazy(() => import('./pages/booking/BookingPage'))
const Dashboard = lazy(() => import('./pages/dashboard/Dashboard'))
const AgendaPage = lazy(() => import('./pages/agenda/AgendaPage'))
const ClientsPage = lazy(() => import('./pages/clients/ClientsPage'))
const FinancePage = lazy(() => import('./pages/finance/FinancePage'))
const AvailabilityPage = lazy(() => import('./pages/availability/AvailabilityPage'))
const PortfolioPage = lazy(() => import('./pages/portfolio/PortfolioPage'))
const SettingsPage = lazy(() => import('./pages/settings/SettingsPage'))

function Private() {
  const { session, loading, recovery } = useAuth()
  if (loading) return <p className="p-10 text-center text-sm">Carregando…</p>
  if (recovery) return <Navigate to="/redefinir-senha" replace />
  return session ? <Layout /> : <Navigate to="/entrar" replace />
}

export default function App() {
  return (
    <Suspense fallback={<p className="p-10 text-center text-sm">Carregando…</p>}>
      <Routes>
        <Route path="/entrar" element={<AuthPage />} />
        <Route path="/redefinir-senha" element={<ResetPasswordPage />} />
        <Route path="/agendar/:slug" element={<BookingPage />} />
        <Route element={<Private />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/agenda" element={<AgendaPage />} />
          <Route path="/clientes" element={<ClientsPage />} />
          <Route path="/financas" element={<FinancePage />} />
          <Route path="/horarios" element={<AvailabilityPage />} />
          <Route path="/portfolio" element={<PortfolioPage />} />
          <Route path="/ajustes" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
