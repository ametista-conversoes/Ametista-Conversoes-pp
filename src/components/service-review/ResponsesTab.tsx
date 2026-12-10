import { useState } from 'react'
import { Check, Pencil, RefreshCw, Sparkles, X } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useResponses, useUpdateCycle, useUpdateResponse, type CycleRecord, type ResponseRecord } from '@/hooks/useServiceReview'
import { generateServiceReviewResponses } from '@/lib/cassie'
import { LOSS_POINT_LABEL, LOSS_POINTS } from '../../../supabase/functions/_shared/service-review.ts'

const card = 'rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6'
const statusStyle = {
  rascunho: 'border-amber-500/20 bg-amber-500/10 text-amber-400',
  aprovada: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
  descartada: 'border-slate-500/20 bg-slate-500/10 text-slate-400',
} as const

/** Parte 3: respostas rápidas sugeridas pela C.A.S.S.I.E. (modo interno),
 * com revisão manual — só as aprovadas vão para o Roteiro v2. */
export function ResponsesTab({ cycle, locked }: { cycle: CycleRecord; locked: boolean }) {
  const qc = useQueryClient()
  const { data: responses } = useResponses(cycle.id)
  const updateCycle = useUpdateCycle()
  const [replies, setReplies] = useState(cycle.current_quick_replies ?? '')
  const [busy, setBusy] = useState<string | null>(null)
  const published = !!cycle.published_at

  async function generate(lossPoint?: string) {
    setBusy(lossPoint ?? 'all')
    try {
      if (replies !== (cycle.current_quick_replies ?? '')) await updateCycle.mutateAsync({ id: cycle.id, client_id: cycle.client_id, current_quick_replies: replies.trim() || null })
      const n = await generateServiceReviewResponses(cycle.id, lossPoint)
      await qc.invalidateQueries({ queryKey: ['service-review-responses', cycle.id] })
      await qc.invalidateQueries({ queryKey: ['service-review-cycles', cycle.client_id] })
      toast.success(`${n} resposta(s) sugerida(s). Revise antes de aprovar.`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível gerar as respostas.')
    } finally {
      setBusy(null)
    }
  }

  const byPoint = LOSS_POINTS.map((p) => ({ point: p, items: (responses ?? []).filter((r) => r.loss_point === p) })).filter((g) => g.items.length)

  return (
    <div className="space-y-6">
      <Card className={card}>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 p-0">
          <div>
            <CardTitle className="text-base">Gerar respostas</CardTitle>
            <CardDescription>
              A C.A.S.S.I.E. recebe só o resumo e as objeções em texto — nunca os prints nem as observações. Fórmula: acolher → responder → 2 opções de horário.
            </CardDescription>
          </div>
          {!locked && !published && (
            <Button size="sm" onClick={() => generate()} disabled={busy !== null}>
              <Sparkles className="mr-1 h-4 w-4" /> {busy === 'all' ? 'Gerando...' : 'Gerar respostas'}
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-1.5 p-0 pt-4">
          <Label htmlFor="current-replies">Respostas rápidas atuais do cliente (cole aqui, opcional)</Label>
          <Textarea
            id="current-replies"
            rows={4}
            maxLength={4000}
            disabled={locked || published}
            value={replies}
            placeholder="/oi Olá! Obrigada pelo contato…"
            onChange={(e) => setReplies(e.target.value)}
            onBlur={() => replies !== (cycle.current_quick_replies ?? '') && updateCycle.mutate({ id: cycle.id, client_id: cycle.client_id, current_quick_replies: replies.trim() || null })}
          />
        </CardContent>
      </Card>

      {byPoint.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma resposta gerada ainda.</p>}
      {byPoint.map((g) => (
        <Card key={g.point} className={card} data-testid={`responses-${g.point}`}>
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 p-0">
            <CardTitle className="text-base">{LOSS_POINT_LABEL[g.point]}</CardTitle>
            {!locked && !published && (
              <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => generate(g.point)}>
                <RefreshCw className="mr-1 h-4 w-4" /> {busy === g.point ? 'Gerando...' : 'Gerar outra versão'}
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-3 p-0 pt-4">
            {g.items.map((r) => (
              <ResponseItem key={r.id} r={r} readOnly={locked || published} />
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

function ResponseItem({ r, readOnly }: { r: ResponseRecord; readOnly: boolean }) {
  const update = useUpdateResponse()
  const [editing, setEditing] = useState(false)
  const [shortcut, setShortcut] = useState(r.shortcut)
  const [message, setMessage] = useState(r.message)
  const [process, setProcess] = useState(r.process_recommendation ?? '')
  const set = (patch: Partial<ResponseRecord>) => update.mutateAsync({ id: r.id, cycle_id: r.cycle_id, ...patch })

  return (
    <div className={`space-y-2 rounded-lg border border-[#1A2540] p-3 ${r.status === 'descartada' ? 'opacity-60' : ''}`}>
      <div className="flex flex-wrap items-center gap-2">
        <code className="rounded bg-background/60 px-1.5 py-0.5 text-sm text-purple-300">{r.shortcut}</code>
        <Badge className={statusStyle[r.status]}>{r.status === 'aprovada' ? 'Aprovada' : r.status === 'descartada' ? 'Descartada' : 'Rascunho'}</Badge>
      </div>
      {editing ? (
        <div className="space-y-2">
          <Input aria-label="Atalho" value={shortcut} maxLength={40} onChange={(e) => setShortcut(e.target.value)} />
          <Textarea aria-label="Texto da resposta" rows={5} maxLength={1200} value={message} onChange={(e) => setMessage(e.target.value)} />
          <Textarea aria-label="Mudança de processo" rows={2} maxLength={600} placeholder="Mudança de processo (opcional)" value={process} onChange={(e) => setProcess(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => setEditing(false)}>
              Cancelar
            </Button>
            <Button
              size="sm"
              onClick={async () => {
                const sc = shortcut.trim().replace(/\s+/g, '').toLowerCase()
                await set({ shortcut: sc.startsWith('/') ? sc : `/${sc}`, message: message.trim(), process_recommendation: process.trim() || null })
                setEditing(false)
              }}
            >
              Salvar
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className="whitespace-pre-line text-sm text-foreground">{r.message}</p>
          {r.why && <p className="text-xs text-muted-foreground">Por quê: {r.why}</p>}
          {r.process_recommendation && <p className="text-xs text-amber-300">Processo: {r.process_recommendation}</p>}
        </>
      )}
      {!readOnly && !editing && (
        <div className="flex flex-wrap gap-2">
          {r.status !== 'aprovada' && (
            <Button size="sm" onClick={() => set({ status: 'aprovada' })}>
              <Check className="mr-1 h-4 w-4" /> Aprovar
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
            <Pencil className="mr-1 h-4 w-4" /> Editar
          </Button>
          {r.status !== 'descartada' && (
            <Button size="sm" variant="ghost" className="text-muted-foreground hover:text-destructive" onClick={() => set({ status: 'descartada' })}>
              <X className="mr-1 h-4 w-4" /> Descartar
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
