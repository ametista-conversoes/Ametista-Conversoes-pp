import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useSaveCompetitor, type CompetitorRecord } from '@/hooks/useCompetitorAnalysis'

interface CompetitorDialogProps {
  clientId: string
  competitor: CompetitorRecord | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

const blank = { name: '', instagram: '', facebook_url: '', site_url: '', maps_url: '', reason: '', active: true }

/** Cadastro/edição de um concorrente do cliente. */
export function CompetitorDialog({ clientId, competitor, open, onOpenChange }: CompetitorDialogProps) {
  const save = useSaveCompetitor()
  const [form, setForm] = useState(() =>
    competitor
      ? {
          name: competitor.name,
          instagram: competitor.instagram ?? '',
          facebook_url: competitor.facebook_url ?? '',
          site_url: competitor.site_url ?? '',
          maps_url: competitor.maps_url ?? '',
          reason: competitor.reason ?? '',
          active: competitor.active,
        }
      : blank,
  )
  const set = (k: keyof typeof blank, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }))
  const opt = (v: string) => (v.trim() ? v.trim() : null)

  async function handleSave() {
    if (!form.name.trim()) return
    await save.mutateAsync({
      id: competitor?.id,
      client_id: clientId,
      name: form.name.trim(),
      instagram: opt(form.instagram),
      facebook_url: opt(form.facebook_url),
      site_url: opt(form.site_url),
      maps_url: opt(form.maps_url),
      reason: opt(form.reason),
      active: form.active,
    })
    onOpenChange(false)
  }

  const field = (k: 'instagram' | 'facebook_url' | 'site_url' | 'maps_url', label: string, placeholder: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`competitor-${k}`}>{label}</Label>
      <Input id={`competitor-${k}`} value={form[k]} placeholder={placeholder} onChange={(e) => set(k, e.target.value)} />
    </div>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{competitor ? 'Editar concorrente' : 'Novo concorrente'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="competitor-name">Nome</Label>
            <Input id="competitor-name" value={form.name} onChange={(e) => set('name', e.target.value)} />
          </div>
          {field('instagram', 'Instagram', '@perfil')}
          {field('facebook_url', 'Página do Facebook', 'https://facebook.com/...')}
          {field('site_url', 'Site', 'https://...')}
          {field('maps_url', 'Ficha no Google Maps', 'https://maps.google.com/...')}
          <div className="space-y-1.5">
            <Label htmlFor="competitor-reason">Por que entrou na lista</Label>
            <Textarea id="competitor-reason" rows={2} value={form.reason} onChange={(e) => set('reason', e.target.value)} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={form.active} onCheckedChange={(v) => set('active', v === true)} />
            Ativo (entra nas análises do mês)
          </label>
        </div>
        <DialogFooter>
          <Button onClick={handleSave} disabled={!form.name.trim() || save.isPending}>
            {save.isPending ? 'Salvando...' : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
