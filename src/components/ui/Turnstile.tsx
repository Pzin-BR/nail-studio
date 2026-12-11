import { useEffect, useRef } from 'react'

declare global { interface Window { turnstile?: { render: (el: HTMLElement, o: object) => string; reset: (id?: string) => void } } }

// Widget Cloudflare Turnstile. O token é validado no servidor (Edge Function public-booking).
export default function Turnstile({ onToken, resetKey }: { onToken: (t: string) => void; resetKey: number }) {
  const ref = useRef<HTMLDivElement>(null); const id = useRef<string>()
  useEffect(() => {
    const mount = () => {
      if (ref.current && !id.current && window.turnstile)
        id.current = window.turnstile.render(ref.current, { sitekey: import.meta.env.VITE_TURNSTILE_SITE_KEY, callback: onToken, 'expired-callback': () => onToken('') })
    }
    if (window.turnstile) return mount()
    const s = document.createElement('script')
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true; s.onload = mount
    document.head.appendChild(s)
  }, [onToken])
  useEffect(() => { if (id.current) { window.turnstile?.reset(id.current); onToken('') } }, [resetKey, onToken])
  return <div ref={ref} />
}
