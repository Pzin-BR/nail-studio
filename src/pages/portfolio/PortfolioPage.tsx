import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { uploadMedia } from '../../lib/util'

type Img = { id: string; image_url: string; caption: string | null; position: number }

export default function PortfolioPage() {
  const { session } = useAuth()
  const [imgs, setImgs] = useState<Img[]>([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const load = useCallback(async () => {
    const { data } = await supabase.from('portfolio_images').select('*').order('position'); setImgs((data ?? []) as Img[])
  }, [])
  useEffect(() => { load() }, [load])

  async function upload(files: FileList | null) {
    if (!files?.length) return
    setBusy(true); setErr('')
    try {
      let pos = imgs.reduce((m, i) => Math.max(m, i.position), 0)
      for (const f of Array.from(files)) {
        const url = await uploadMedia(session!.user.id, f, 'portfolio')
        const { error } = await supabase.from('portfolio_images').insert({ professional_id: session!.user.id, image_url: url, position: ++pos })
        if (error) throw error
      }
    } catch (e) { setErr((e as Error).message || 'Falha no envio.') }
    setBusy(false); load()
  }
  async function swap(a: Img, b?: Img) {
    if (!b) return
    await Promise.all([supabase.from('portfolio_images').update({ position: b.position }).eq('id', a.id), supabase.from('portfolio_images').update({ position: a.position }).eq('id', b.id)]); load()
  }
  async function remove(i: Img) {
    if (!confirm('Excluir esta foto?')) return
    await supabase.storage.from('media').remove([i.image_url.split('/media/')[1]])
    await supabase.from('portfolio_images').delete().eq('id', i.id); load()
  }

  return (
    <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      <header className="flex items-center justify-between"><h1 className="text-3xl">Portfólio</h1>
        <label className={`btn cursor-pointer ${busy ? 'opacity-50' : ''}`}>{busy ? 'Enviando…' : 'Enviar fotos'}<input type="file" accept="image/*" multiple disabled={busy} className="sr-only" onChange={(ev) => upload(ev.target.files)} /></label></header>
      <p className="text-sm">Estas fotos aparecem na sua página pública de agendamento, na ordem abaixo.</p>
      {err && <p role="alert" className="text-sm text-red-800">{err}</p>}
      {imgs.length === 0 && <p className="card text-sm">Envie fotos dos seus melhores trabalhos para atrair novas clientes.</p>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {imgs.map((i, n) => (<div key={i.id} className="card space-y-2 !p-2"><img src={i.image_url} alt={i.caption ?? 'Trabalho'} className="aspect-square w-full rounded-2xl object-cover" />
          <input className="input !py-1.5" placeholder="Legenda" defaultValue={i.caption ?? ''} onBlur={(ev) => ev.target.value !== (i.caption ?? '') && supabase.from('portfolio_images').update({ caption: ev.target.value || null }).eq('id', i.id).then(load)} />
          <div className="flex justify-between"><button aria-label="Mover para trás" disabled={n === 0} onClick={() => swap(i, imgs[n - 1])}><ArrowLeft size={18} /></button>
            <button aria-label="Excluir foto" onClick={() => remove(i)}><Trash2 size={18} /></button>
            <button aria-label="Mover para frente" disabled={n === imgs.length - 1} onClick={() => swap(i, imgs[n + 1])}><ArrowRight size={18} /></button></div></div>))}
      </div>
    </main>
  )
}
