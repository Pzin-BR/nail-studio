import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

type Ctx = { session: Session | null; loading: boolean; recovery: boolean; clearRecovery: () => void }
const AuthCtx = createContext<Ctx>({ session: null, loading: true, recovery: false, clearRecovery: () => {} })
export const useAuth = () => useContext(AuthCtx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [recovery, setRecovery] = useState(() => window.location.hash.includes('type=recovery'))
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false) })
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'PASSWORD_RECOVERY') setRecovery(true) // o link do e-mail cria uma sessão temporária de recuperação
    })
    return () => data.subscription.unsubscribe()
  }, [])
  return <AuthCtx.Provider value={{ session, loading, recovery, clearRecovery: () => setRecovery(false) }}>{children}</AuthCtx.Provider>
}
