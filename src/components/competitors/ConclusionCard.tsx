import { useState } from 'react'
import { FileDown, Send, Sparkles, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { usePublishAnalysis, useUpdateAnalysis, type CompetitorAnalysisRecord } from '@/hooks/useCompetitorAnalysis'
import { suggestCompetitorConclusion } from '@/lib/cassie'
import { downloadCompetitorPdf } from '@/lib/competitor-pdf'
import type { Conclusion, ConclusionAction, EntryValues } from '../../../supabase/functions/_shared/competitor-compare.ts'

interface ConclusionCardProps {
  analysis: CompetitorAnalysisRecord
  clientName: string
  /** Lado do cliente com os automáticos — gravado como retrato ao publicar. */
  clientValues: EntryValues
}

const emptyAction = (): ConclusionAction => ({ acao: '', responsavel: '', como_medir: '' })
const threeActions = (list: ConclusionAction[] | null | undefined) => [0, 1, 2].map((i) => ({ ...emptyAction(), ...(list?.[i] ?? {}) }))

/** Conclusão do mês (Parte 4): alertas, oportunidades e 3 ações; sugestão da
 * Consultora; publicação na Análise do Gestor; PDF de 1 página. */
export function ConclusionCard({ analysis, clientName, clientValues }: ConclusionCardProps) {
  const update = useUpdateAnalysis()
  const publish = usePublishAnalysis()
  const published = analysis.status === 'publicada'
  const [alerts, setAlerts] = useState(analysis.alerts ?? '')
  const [opportunities, setOpportunities] = useState(analysis.opportunities ?? '')
  const [actions, setActions] = useState<ConclusionAction[]>(threeActions(analysis.actions))
  const [suggesting, setSuggesting] = useState(false)
  const [confirmPublish, setConfirmPublish] = useState(false)

  const conclusion = (): Conclusion => ({
    alerts: alerts.trim() || null,
    opportunities: opportunities.trim() || null,
    actions: actions.filter((a) => a.acao.trim()),
  })
  const setAction = (i: number, k: keyof ConclusionAction, v: string) => setActions((list) => list.map((a, j) => (j === i ? { ...a, [k]: v } : a)))

  async function handleSuggest() {
    setSuggesting(true)
    try {
      const draft = await suggestCompetitorConclusion(analysis.id)
      setAlerts(draft.alerts ?? '')
      setOpportunities(draft.opportunities ?? '')
      setActions(threeActions(draft.actions))
      toast.success('Rascunho sugerido. Revise e salve.')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível gerar a sugestão.')
    } finally {
      setSuggesting(false)
    }
  }

  const saveDraft = () => update.mutateAsync({ id: analysis.id, client_id: analysis.client_id, ...conclusion() })

  return (
    <Card className="rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 p-0">
        <div>
          <CardTitle className="text-base">Conclusão e reunião</CardTitle>
          <CardDescription>O cliente vê só esta conclusão, sem nomes, dados brutos ou prints dos concorrentes.</CardDescription>
        </div>
        {!published && (
          <Button size="sm" variant="outline" onClick={handleSuggest} disabled={suggesting}>
            <Sparkles className="mr-1 h-4 w-4" /> {suggesting ? 'Gerando...' : 'Sugerir conclusão'}
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4 p-0 pt-4">
        <div className="space-y-1.5">
          <Label htmlFor="conclusion-alerts">Alertas</Label>
          <Textarea id="conclusion-alerts" rows={3} maxLength={700} value={alerts} disabled={published} onChange={(e) => setAlerts(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="conclusion-opportunities">Oportunidades</Label>
          <Textarea id="conclusion-opportunities" rows={3} maxLength={700} value={opportunities} disabled={published} onChange={(e) => setOpportunities(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label>3 ações para o próximo mês</Label>
          {actions.map((a, i) => (
            <div key={i} className="grid gap-2 rounded-lg border border-[#1A2540] p-3 md:grid-cols-[2fr_1fr_1.5fr]">
              <Input aria-label={`Ação ${i + 1}`} placeholder={`Ação ${i + 1}`} maxLength={200} value={a.acao} disabled={published} onChange={(e) => setAction(i, 'acao', e.target.value)} />
              <Input aria-label={`Responsável pela ação ${i + 1}`} placeholder="Responsável" maxLength={80} value={a.responsavel} disabled={published} onChange={(e) => setAction(i, 'responsavel', e.target.value)} />
              <Input aria-label={`Como medir a ação ${i + 1}`} placeholder="Como medir" maxLength={160} value={a.como_medir} disabled={published} onChange={(e) => setAction(i, 'como_medir', e.target.value)} />
            </div>
          ))}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => downloadCompetitorPdf(clientName, analysis.reference_month, conclusion())}>
            <FileDown className="mr-1 h-4 w-4" /> PDF da reunião
          </Button>
          {published ? (
            <Button variant="outline" size="sm" onClick={() => update.mutate({ id: analysis.id, client_id: analysis.client_id, status: 'rascunho' })}>
              <Undo2 className="mr-1 h-4 w-4" /> Voltar para rascunho
            </Button>
          ) : (
            <>
              <Button variant="outline" size="sm" disabled={update.isPending} onClick={() => saveDraft()}>
                Salvar rascunho
              </Button>
              <Button size="sm" disabled={publish.isPending} onClick={() => setConfirmPublish(true)}>
                <Send className="mr-1 h-4 w-4" /> Publicar
              </Button>
            </>
          )}
        </div>
      </CardContent>

      <Dialog open={confirmPublish} onOpenChange={setConfirmPublish}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Publicar a análise do mês?</DialogTitle>
            <DialogDescription>
              A conclusão vai para a Análise estratégica mensal do cliente (seção de concorrência) e os números automáticos do cliente ficam gravados como estão hoje. Prints e dados dos concorrentes não vão para o cliente.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmPublish(false)}>
              Cancelar
            </Button>
            <Button
              disabled={publish.isPending}
              onClick={async () => {
                await publish.mutateAsync({ analysis, clientValues, conclusion: conclusion() })
                setConfirmPublish(false)
              }}
            >
              Publicar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
