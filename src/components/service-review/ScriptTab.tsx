import { useMemo, useState } from 'react'
import { Copy, FileDown, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useClientMetrics } from '@/hooks/useMetrics'
import { usePublishScript, useResponses, type ConversationRecord, type CycleRecord, type ReviewClient } from '@/hooks/useServiceReview'
import { formatDateTime } from '@/lib/format'
import { buildServiceScriptPdf, serviceScriptFileName } from '@/lib/service-script-pdf'
import { canGenerateRoteiro, clientScriptMessage, lossSummary, scriptAnalysisText, suggestedGoal, whatWeSaw } from '../../../supabase/functions/_shared/service-review.ts'

const card = 'rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6'
const cleanName = (n: string) => n.replace(/\s*\(demo\)\s*$/i, '')

/** Parte 4: Roteiro v2 de 1 página (só com resposta aprovada), publicação e
 * mensagem para o cliente. */
export function ScriptTab({ cycle, client, conversations }: { cycle: CycleRecord; client: ReviewClient; conversations: ConversationRecord[] }) {
  const { data: responses } = useResponses(cycle.id)
  const { data: month } = useClientMetrics(cycle.client_id, cycle.reference_month)
  const publish = usePublishScript()
  const published = !!cycle.published_at
  const approved = (responses ?? []).filter((r) => r.status === 'aprovada')
  const top = lossSummary(conversations).filter((t) => t.top)
  const saw = whatWeSaw(top, conversations.length)
  const processFromAi = approved.map((r) => r.process_recommendation).filter(Boolean).join('\n')
  const [processChanges, setProcessChanges] = useState(cycle.process_changes ?? processFromAi)
  const [goal, setGoal] = useState(cycle.next_month_goal ?? '')
  const [confirm, setConfirm] = useState(false)
  const goalSuggestion = suggestedGoal(month?.current.metrics.leadToScheduled ?? null)
  const canGenerate = canGenerateRoteiro(responses ?? [])
  const name = cleanName(client.name)
  const pdfInput = useMemo(
    () => ({ clientName: name, referenceMonth: cycle.reference_month, top, totalConversations: conversations.length, approved, processChanges: processChanges.trim() || null, goal: (goal || goalSuggestion).trim() || null }),
    [name, cycle.reference_month, top, conversations.length, approved, processChanges, goal, goalSuggestion],
  )
  const message = clientScriptMessage(name, approved)

  return (
    <div className="space-y-6">
      {!canGenerate && <p className="text-sm text-muted-foreground">Aprove pelo menos 1 resposta na aba Respostas para gerar o Roteiro v2.</p>}

      <Card className={card}>
        <CardHeader className="p-0">
          <CardTitle className="text-base">Roteiro v2 (1 página)</CardTitle>
          <CardDescription>Sem dados pessoais: pontos de perda, respostas aprovadas, processo e meta.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5 p-0 pt-4 text-sm" data-testid="script-preview">
          <section>
            <h3 className="pb-1 font-semibold text-purple-300">1. O que vimos</h3>
            {top.length === 0 ? <p className="text-muted-foreground">—</p> : (
              <>
                <p className="text-foreground">{saw.intro}</p>
                <ul className="mt-1 list-disc pl-5 text-muted-foreground marker:text-purple-400">
                  {saw.items.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </>
            )}
          </section>
          <section className="space-y-2">
            <h3 className="font-semibold text-purple-300">2. O que muda</h3>
            {approved.map((r) => (
              <div key={r.id}>
                <code className="text-purple-300">{r.shortcut}</code>
                <p className="whitespace-pre-line text-foreground">{r.message}</p>
              </div>
            ))}
            <div className="space-y-1.5 pt-1">
              <Label htmlFor="process-changes">Mudanças de processo</Label>
              <Textarea id="process-changes" rows={3} maxLength={800} disabled={published} value={processChanges} onChange={(e) => setProcessChanges(e.target.value)} />
            </div>
          </section>
          <section className="space-y-1.5">
            <h3 className="font-semibold text-purple-300">3. Meta para o próximo mês</h3>
            <Input aria-label="Meta para o próximo mês" maxLength={200} disabled={published} placeholder={goalSuggestion} value={goal} onChange={(e) => setGoal(e.target.value)} />
            {!goal && !published && <p className="text-xs text-muted-foreground">Sugestão pela taxa atual: {goalSuggestion}</p>}
          </section>
        </CardContent>
      </Card>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" disabled={!canGenerate} onClick={() => buildServiceScriptPdf(pdfInput).save(serviceScriptFileName(name, cycle.reference_month))}>
          <FileDown className="mr-1 h-4 w-4" /> Gerar Roteiro v2 (PDF)
        </Button>
        {!published && (
          <Button disabled={!canGenerate || publish.isPending} onClick={() => setConfirm(true)}>
            <Send className="mr-1 h-4 w-4" /> Publicar para o cliente
          </Button>
        )}
      </div>

      {published && (
        <Card className={card}>
          <CardHeader className="p-0">
            <CardTitle className="text-base">Publicado em {formatDateTime(cycle.published_at)}</CardTitle>
            <CardDescription>Está nos Arquivos do cliente (pasta "Roteiro de atendimento") e na Análise do Gestor do período.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 p-0 pt-4">
            <p className="whitespace-pre-line rounded-lg border border-[#1A2540] bg-background/40 p-3 text-sm text-foreground" data-testid="client-script-message">
              {message}
            </p>
            <Button
              size="sm"
              onClick={async () => {
                await navigator.clipboard.writeText(message)
                toast.success('Mensagem copiada.')
              }}
            >
              <Copy className="mr-1 h-4 w-4" /> Copiar mensagem para o cliente
            </Button>
          </CardContent>
        </Card>
      )}

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Publicar o Roteiro v2?</DialogTitle>
            <DialogDescription>
              O PDF vai para os Arquivos do cliente, ele recebe uma notificação, a seção entra na Análise do Gestor do período e o ciclo passa a medir o resultado no mês seguinte.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>
              Cancelar
            </Button>
            <Button
              disabled={publish.isPending}
              onClick={async () => {
                const doc = buildServiceScriptPdf(pdfInput)
                await publish.mutateAsync({
                  cycle,
                  client,
                  pdf: doc.output('blob'),
                  fileName: serviceScriptFileName(name, cycle.reference_month),
                  analysisText: scriptAnalysisText(top, approved, pdfInput.goal),
                  processChanges: pdfInput.processChanges,
                  goal: pdfInput.goal,
                })
                setConfirm(false)
              }}
            >
              Publicar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
