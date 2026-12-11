import { Suspense } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { CalendarDays, Clock, Home, Image as ImageIcon, LogOut, Settings, Users, Wallet } from 'lucide-react'
import { supabase } from '../../lib/supabase'

const NAV = [
  { to: '/', label: 'Início', Icon: Home }, { to: '/agenda', label: 'Agenda', Icon: CalendarDays },
  { to: '/clientes', label: 'Clientes', Icon: Users }, { to: '/financas', label: 'Finanças', Icon: Wallet },
  { to: '/horarios', label: 'Horários', Icon: Clock }, { to: '/portfolio', label: 'Portfólio', Icon: ImageIcon },
  { to: '/ajustes', label: 'Ajustes', Icon: Settings },
]

export default function Layout() {
  const side = ({ isActive }: { isActive: boolean }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${isActive ? 'bg-blush font-medium text-rosewood' : 'hover:bg-nude/50'}`
  const tab = ({ isActive }: { isActive: boolean }) => `flex flex-col items-center gap-0.5 py-2 text-[10px] ${isActive ? 'text-rosewood' : ''}`
  return (
    <div className="md:pl-56">
      <aside className="fixed inset-y-0 left-0 hidden w-56 flex-col border-r border-nude bg-white p-4 md:flex">
        <p className="mb-6 px-3 font-display text-2xl">Nail Studio</p>
        <nav className="flex-1 space-y-1">{NAV.map(({ to, label, Icon }) => <NavLink key={to} to={to} end={to === '/'} className={side}><Icon size={18} />{label}</NavLink>)}</nav>
        <button className="btn-ghost gap-2" onClick={() => supabase.auth.signOut()}><LogOut size={16} />Sair</button>
      </aside>
      <div className="pb-24 md:pb-8"><Suspense fallback={<p className="p-10 text-center text-sm">Carregando…</p>}><Outlet /></Suspense></div>
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-7 border-t border-nude bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {NAV.map(({ to, label, Icon }) => <NavLink key={to} to={to} end={to === '/'} className={tab}><Icon size={20} />{label}</NavLink>)}
      </nav>
    </div>
  )
}
