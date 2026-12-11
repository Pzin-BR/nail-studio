import type { InputHTMLAttributes, ReactNode } from 'react'
import { X } from 'lucide-react'

export default function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-cocoa/40 md:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-md space-y-3 overflow-y-auto rounded-t-3xl bg-cream p-5 md:rounded-3xl">
        <div className="flex items-center justify-between"><h2 className="text-xl">{title}</h2>
          <button aria-label="Fechar" onClick={onClose} className="rounded-full p-1 hover:bg-nude/60"><X size={20} /></button></div>
        {children}
      </div>
    </div>
  )
}
export const Field = ({ label, ...p }: { label: string } & InputHTMLAttributes<HTMLInputElement>) => (
  <label className="block text-sm"><span className="mb-1 block">{label}</span><input className="input" {...p} /></label>
)
