import { useState } from 'react'
import { ArrowLeft, ArrowRight, Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConversationEditor } from '@/components/service-review/ConversationEditor'
import { CycleSummary } from '@/components/service-review/CycleSummary'
import { ResponsesTab } from '@/components/service-review/ResponsesTab'
import { ScriptTab } from '@/components/service-review/ScriptTab'
import { BeforeAfterCard } from '@/components/service-review/BeforeAfterCard'
import {
  useConversations,
  useCycleHistory,
  useDeleteConversation,
  useDeleteCycle,
  useReviewPrints,
  useUpdateCycle,
  type CycleRecord,
  type ReviewClient,
} from '@/hooks/useServiceReview'
import { formatDate, formatDateTime } from '@/lib/format'
import { monthName } from '@/lib/metrics'
import {
  CYCLE_STATUS_HELP,
  CYCLE_STATUS_LABEL,
  MILESTONE_STATUSES,
  CYCLE_STATUSES,
  FINAL_LABEL_TEXT,
  LOSS_POINT_LABEL,
  nextManualStatus,
  previousManualStatus,
} from '../../../supabase/functions/_shared/service-review.ts'

const card = 'rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6'

const HISTORY_TEXT: Record<string, string> = {
  ciclo_criado: 'Ciclo criado',
  status: 'Status',
  prints_apagados: 'Prints apagados (LGPD, 90 dias após encerrar)',
  roteiro_publicado: 'Roteiro v2 publicado',
  respostas_geradas: 'Respostas geradas pela C.A.S.S.I.E.',
}

/** Um ciclo de revisão: status, conversas, resumo e histórico. */
export function CyclePanel({ cycle, client }: { cycle: CycleRecord; client: ReviewClient }) {
  const update = useUpdateCycle()
  const removeCycle = useDeleteCycle()
  const removeConversation = useDeleteConversation()
  const { data: conversations } = useConversations(cycle.id)
  const { data: prints } = useReviewPrints(cycle.id)
  const { data: history } = useCycleHistory(cycle.id)
  const [editor, setEditor] = useState<{ startId: string | null } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const next = nextManualStatus(cycle.status)
  const prev = previousManualStatus(cycle.status)
  const locked = cycle.status === 'encerrado'
  const stepIndex = CYCLE_STATUSES.indexOf(cycle.status)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold text-foreground">{monthName(cycle.reference_month)}</h2>
        <Badge className="border-purple-600/20 bg-purple-600/15 text-purple-400" data-testid="cycle-status">
          {CYCLE_STATUS_LABEL[cycle.status]}
        </Badge>
        <div className="ml-auto flex gap-2">
          {prev && (
            <Button size="sm" variant="outline" onClick={() => update.mutate({ id: cycle.id, client_id: cycle.client_id, status: prev })}>
              <ArrowLeft className="mr-1 h-4 w-4" /> Voltar para {CYCLE_STATUS_LABEL[prev].toLowerCase()}
            </Button>
          )}
          {next && (
            <Button size="sm" onClick={() => update.mutate({ id: cycle.id, client_id: cycle.client_id, status: next })}>
              {CYCLE_STATUS_LABEL[next]} <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          )}
          {!cycle.published_at && (
            <Button size="sm" variant="ghost" className="text-muted-foreground hover:text-destructive" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="mr-1 h-4 w-4" /> Apagar ciclo
            </Button>
          )}
        </div>
      </div>

      <ol className="flex flex-wrap gap-2 text-xs" aria-label="Etapas do ciclo">
        {CYCLE_STATUSES.map((s, i) => {
          // Concluída: etapas anteriores e o marco atual (roteiro publicado / encerrado).
          const done = i < stepIndex || (i === stepIndex && MILESTONE_STATUSES.has(s))
          const current = i === stepIndex && !done
          return (
            <li
              key={s}
              title={CYCLE_STATUS_HELP[s]}
              aria-current={i === stepIndex ? 'step' : undefined}
              className={`rounded-md border px-2 py-1 ${done ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400' : current ? 'border-purple-600/20 bg-purple-600/15 text-purple-400' : 'border-[#1A2540] text-muted-foreground'}`}
            >
              {done ? '✓' : `${i + 1}.`} {CYCLE_STATUS_LABEL[s]}
            </li>
          )
        })}
      </ol>
      <p className="text-xs text-muted-foreground" data-testid="cycle-status-help">
        {CYCLE_STATUS_HELP[cycle.status]}
        {cycle.status === 'roteiro_publicado' && cycle.measure_month && ` Começa em ${formatDate(cycle.measure_month)}.`}
      </p>

      <Tabs defaultValue="conversas">
        <TabsList className="flex h-auto flex-wrap justify-start">
          <TabsTrigger value="conversas">Conversas ({conversations?.length ?? 0})</TabsTrigger>
          <TabsTrigger value="resumo">Resumo</TabsTrigger>
          <TabsTrigger value="respostas">Respostas</TabsTrigger>
          <TabsTrigger value="roteiro">Roteiro v2</TabsTrigger>
          <TabsTrigger value="historico">Histórico</TabsTrigger>
        </TabsList>

        <TabsContent value="conversas" className="pt-4">
          <Card className={card}>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 p-0">
              <div>
                <CardTitle className="text-base">Conversas</CardTitle>
                <CardDescription>Ideal: 20 a 30 conversas, com nome e número cobertos.</CardDescription>
              </div>
              {!locked && (
                <Button size="sm" onClick={() => setEditor({ startId: null })}>
                  <Plus className="mr-1 h-4 w-4" /> Cadastrar conversas
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0 pt-4">
              {(conversations ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma conversa cadastrada.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr className="border-b border-[#1A2540] text-left text-xs text-muted-foreground">
                        <th className="py-2 pr-3 font-medium">#</th>
                        <th className="py-2 pr-3 font-medium">Ponto de perda</th>
                        <th className="py-2 pr-3 font-medium">Etiqueta</th>
                        <th className="py-2 pr-3 font-medium">Objeção do lead</th>
                        <th className="py-2 pr-3 font-medium">Prints</th>
                        <th className="py-2 font-medium" />
                      </tr>
                    </thead>
                    <tbody>
                      {(conversations ?? []).map((c, i) => (
                        <tr key={c.id} className="cursor-pointer border-b border-[#1A2540] align-top last:border-0 hover:bg-[#1A2540]/40" onClick={() => setEditor({ startId: c.id })}>
                          <td className="py-2 pr-3 text-muted-foreground">{i + 1}</td>
                          <td className="py-2 pr-3">{c.loss_point ? LOSS_POINT_LABEL[c.loss_point] : '—'}</td>
                          <td className="py-2 pr-3">{c.final_label ? FINAL_LABEL_TEXT[c.final_label] : '—'}</td>
                          <td className="max-w-xs truncate py-2 pr-3 text-muted-foreground">{c.lead_question ?? '—'}</td>
                          <td className="py-2 pr-3">{(prints ?? []).filter((p) => p.conversation_id === c.id).length}</td>
                          <td className="py-2 text-right">
                            {!locked && (
                              <Button
                                size="icon"
                                variant="ghost"
                                aria-label={`Apagar conversa ${i + 1}`}
                                className="text-muted-foreground hover:text-destructive"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  removeConversation.mutate(c)
                                }}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {cycle.prints_deleted_at && <p className="pt-3 text-xs text-muted-foreground">Prints apagados em {formatDateTime(cycle.prints_deleted_at)} (LGPD). Os textos foram mantidos.</p>}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="resumo" className="pt-4">
          <div className="space-y-6">
            <BeforeAfterCard cycle={cycle} conversations={conversations ?? []} />
            <CycleSummary cycle={cycle} conversations={conversations ?? []} />
          </div>
        </TabsContent>

        <TabsContent value="respostas" className="pt-4">
          <ResponsesTab cycle={cycle} locked={locked} />
        </TabsContent>

        <TabsContent value="roteiro" className="pt-4">
          <ScriptTab cycle={cycle} client={client} conversations={conversations ?? []} />
        </TabsContent>

        <TabsContent value="historico" className="pt-4">
          <Card className={card}>
            <CardHeader className="p-0">
              <CardTitle className="text-base">Histórico</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 p-0 pt-4 text-sm">
              {(history ?? []).map((h) => (
                <p key={h.id} className="text-muted-foreground">
                  <span className="text-foreground">{formatDateTime(h.created_at)}</span> · {HISTORY_TEXT[h.event] ?? h.event}
                  {h.event === 'status' && ` → ${CYCLE_STATUS_LABEL[h.details.para as keyof typeof CYCLE_STATUS_LABEL] ?? String(h.details.para)}`}
                  {h.event === 'prints_apagados' && ` (${String(h.details.quantidade ?? 0)})`}
                </p>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {editor && (
        <ConversationEditor
          key={editor.startId ?? 'new'}
          open
          onOpenChange={(o) => !o && setEditor(null)}
          clientId={client.id}
          cycleId={cycle.id}
          conversations={conversations ?? []}
          prints={prints ?? []}
          startId={editor.startId}
          readOnly={locked}
          segment={client.segment}
        />
      )}

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Apagar o ciclo de {monthName(cycle.reference_month)}?</DialogTitle>
            <DialogDescription>Conversas, prints e respostas deste ciclo são apagados e não dá para desfazer.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" disabled={removeCycle.isPending} onClick={async () => {
              await removeCycle.mutateAsync(cycle)
              setConfirmDelete(false)
            }}>
              Apagar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
