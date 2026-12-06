import { useRef, useState } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useDeletePrint, useUploadPrint, type PrintRecord } from '@/hooks/useCompetitorAnalysis'
import { formatDate } from '@/lib/format'
import { todayIso } from '@/lib/metrics'

interface PrintsFieldProps {
  clientId: string
  analysisId: string
  competitorId: string
  prints: PrintRecord[]
  readOnly: boolean
}

/** Prints de anúncios e da página do concorrente (bucket privado, só gestor). */
export function PrintsField({ clientId, analysisId, competitorId, prints, readOnly }: PrintsFieldProps) {
  const upload = useUploadPrint()
  const remove = useDeletePrint()
  const fileRef = useRef<HTMLInputElement>(null)
  const [kind, setKind] = useState<'anuncio' | 'pagina'>('anuncio')
  const [capturedOn, setCapturedOn] = useState(todayIso())

  return (
    <div className="space-y-3">
      <p className="text-sm text-foreground">Prints</p>
      {prints.length === 0 && <p className="text-xs text-muted-foreground">Nenhum print.</p>}
      <div className="flex flex-wrap gap-3">
        {prints.map((p) => (
          <figure key={p.id} className="w-36 space-y-1">
            {p.signedUrl ? (
              <a href={p.signedUrl} target="_blank" rel="noreferrer noopener">
                <img src={p.signedUrl} alt={`Print de ${p.kind === 'anuncio' ? 'anúncio' : 'página'} de ${formatDate(p.captured_on)}`} className="h-24 w-36 rounded-md border border-[#1A2540] object-cover" />
              </a>
            ) : (
              <div className="h-24 w-36 rounded-md border border-[#1A2540]" />
            )}
            <figcaption className="flex items-center justify-between text-xs text-muted-foreground">
              {p.kind === 'anuncio' ? 'Anúncio' : 'Página'} · {formatDate(p.captured_on)}
              {!readOnly && (
                <button type="button" aria-label="Apagar print" className="text-muted-foreground hover:text-destructive" onClick={() => remove.mutate(p)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </figcaption>
          </figure>
        ))}
      </div>
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2">
          <Select value={kind} onValueChange={(v) => setKind(v as 'anuncio' | 'pagina')}>
            <SelectTrigger className="h-8 w-32" aria-label="Tipo do print">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="anuncio">Anúncio</SelectItem>
              <SelectItem value="pagina">Página</SelectItem>
            </SelectContent>
          </Select>
          <Input type="date" className="h-8 w-40" value={capturedOn} onChange={(e) => setCapturedOn(e.target.value)} aria-label="Data do print" />
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              await upload.mutateAsync({ clientId, analysisId, competitorId, kind, capturedOn: capturedOn || todayIso(), file })
            }}
          />
          <Button type="button" size="sm" variant="outline" disabled={upload.isPending} onClick={() => fileRef.current?.click()}>
            <ImagePlus className="mr-1 h-4 w-4" /> {upload.isPending ? 'Enviando...' : 'Adicionar print'}
          </Button>
        </div>
      )}
    </div>
  )
}
