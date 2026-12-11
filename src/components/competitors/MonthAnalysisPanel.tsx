import { useState } from 'react'
import { Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CompetitorComparison } from '@/components/competitors/CompetitorComparison'
import { ConclusionCard } from '@/components/competitors/ConclusionCard'
import { EntryForm } from '@/components/competitors/EntryForm'
import { PrintsField } from '@/components/competitors/PrintsField'
import {
  useAnalysisEntries,
  useClientAuto,
  useCopyFromPrevious,
  usePrints,
  useUpdateAnalysis,
  type CompetitorAnalysisRecord,
  type CompetitorRecord,
} from '@/hooks/useCompetitorAnalysis'
import { formatDate } from '@/lib/format'
import { monthName } from '@/lib/metrics'
import { emptyEntry, mergeClientValues, strongestCompetitor, type EntryValues } from '../../../supabase/functions/_shared/competitor-compare.ts'

interface MonthAnalysisPanelProps {
  analysis: CompetitorAnalysisRecord
  competitors: CompetitorRecord[]
  previous: CompetitorAnalysisRecord | null
  clientName: string
}

/** Análise de um mês: melhor concorrente, dados, comparação e conclusão. */
export function MonthAnalysisPanel({ analysis, competitors, previous, clientName }: MonthAnalysisPanelProps) {
  const update = useUpdateAnalysis()
  const copy = useCopyFromPrevious()
  const { data: entries, isLoading: entriesLoading } = useAnalysisEntries(analysis.id)
  const { data: auto } = useClientAuto(analysis.client_id, analysis.reference_month)
  const { data: prints } = usePrints(analysis.id)
  const { data: previousEntries } = useAnalysisEntries(previous?.id ?? null)
  const [confirmCopy, setConfirmCopy] = useState(false)
  // Remonta os formulários só depois de copiar (não a cada salvamento, pra não
  // perder o que está sendo digitado em outra aba).
  const [copyVersion, setCopyVersion] = useState(0)
  const published = analysis.status === 'publicada'

  const inMonth = competitors.filter((c) => c.active || entries?.some((e) => e.competitor_id === c.id))
  const entryOf = (competitorId: string | null): EntryValues => {
    const e = entries?.find((x) => x.competitor_id === competitorId)
    return e ? { ...e } : emptyEntry()
  }
  // Publicada: o lado do cliente fica como foi gravado na publicação.
  const clientAuto = published ? {} : (auto?.values ?? {})
  const clientValues = mergeClientValues(entryOf(null), clientAuto)
  const strongest = strongestCompetitor(
    clientValues,
    inMonth.flatMap((c) => {
      const e = entries?.find((x) => x.competitor_id === c.id)
      return e ? [{ id: c.id, name: c.name, values: { ...e } as EntryValues }] : []
    }),
  )
  const autoNotes: Partial<Record<keyof EntryValues, string>> = auto?.oldestIsFirstSeen
    ? { oldest_ad_days: 'Google: no ar desde pelo menos a 1ª sincronização (a API não informa a data de criação).' }
    : {}

  return (
    <div className="space-y-6">
      <Card className="rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6">
        <CardHeader className="p-0">
          <CardTitle className="text-base">Melhor concorrente do mês</CardTitle>
          <CardDescription>Usado na comparação principal com o cliente.</CardDescription>
        </CardHeader>
        <CardContent className="p-0 pt-4">
          <Select
            value={analysis.best_competitor_id ?? ''}
            disabled={published}
            onValueChange={(v) => update.mutate({ id: analysis.id, client_id: analysis.client_id, best_competitor_id: v })}
          >
            <SelectTrigger className="w-full sm:w-72" aria-label="Melhor concorrente do mês">
              <SelectValue placeholder="Escolha o concorrente" />
            </SelectTrigger>
            <SelectContent>
              {inMonth.length === 0 && (
                <p className="px-3 py-2 text-sm text-muted-foreground">Nenhum concorrente cadastrado. Cadastre um na aba "Concorrentes".</p>
              )}
              {inMonth.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {strongest && strongest.id !== analysis.best_competitor_id && (
            <p className="pt-2 text-xs text-amber-300" data-testid="strongest-hint">
              Pelos dados do mês, quem está mais à frente do cliente é {strongest.name} (em {strongest.score} campos).
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 p-0">
          <div>
            <CardTitle className="text-base">Dados do mês</CardTitle>
            <CardDescription>Cliente: automático quando o app já tem o dado. Concorrentes: sempre à mão, com a fonte ao lado.</CardDescription>
          </div>
          {previous && !published && (
            <Button size="sm" variant="outline" onClick={() => setConfirmCopy(true)} disabled={copy.isPending}>
              <Copy className="mr-1 h-4 w-4" /> Copiar do mês anterior
            </Button>
          )}
        </CardHeader>
        <CardContent className="p-0 pt-4">
          {entriesLoading ? (
            <p className="text-sm text-muted-foreground">Carregando...</p>
          ) : (
            <Tabs defaultValue="cliente">
              <TabsList className="flex h-auto flex-wrap justify-start">
                <TabsTrigger value="cliente">Cliente</TabsTrigger>
                {inMonth.map((c) => (
                  <TabsTrigger key={c.id} value={c.id}>
                    {c.name}
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsContent value="cliente" forceMount className="pt-4 data-[state=inactive]:hidden">
                <EntryForm
                  key={`cliente-${copyVersion}`}
                  analysisId={analysis.id}
                  competitorId={null}
                  initial={entryOf(null)}
                  auto={clientAuto}
                  autoNotes={autoNotes}
                  offerSuggestion={auto?.offerSuggestion}
                  readOnly={published}
                />
              </TabsContent>
              {inMonth.map((c) => (
                <TabsContent key={c.id} value={c.id} forceMount className="space-y-6 pt-4 data-[state=inactive]:hidden">
                  <EntryForm key={`${c.id}-${copyVersion}`} analysisId={analysis.id} competitorId={c.id} initial={entryOf(c.id)} readOnly={published} />
                  <PrintsField
                    clientId={analysis.client_id}
                    analysisId={analysis.id}
                    competitorId={c.id}
                    prints={(prints ?? []).filter((p) => p.competitor_id === c.id)}
                    readOnly={published}
                  />
                </TabsContent>
              ))}
            </Tabs>
          )}
        </CardContent>
      </Card>

      <CompetitorComparison
        clientValues={clientValues}
        competitors={inMonth}
        bestCompetitorId={analysis.best_competitor_id}
        entryOf={(id) => {
          const e = entries?.find((x) => x.competitor_id === id)
          return e ? { ...e } : null
        }}
        previousEntryOf={(id) => {
          const e = previousEntries?.find((x) => x.competitor_id === id)
          return e ? { ...e } : null
        }}
      />

      <ConclusionCard key={`${analysis.id}-${analysis.status}`} analysis={analysis} clientName={clientName} clientValues={clientValues} />

      {published && analysis.published_at && <p className="text-xs text-muted-foreground">Publicada em {formatDate(analysis.published_at)}.</p>}

      <Dialog open={confirmCopy} onOpenChange={setConfirmCopy}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Copiar do mês anterior?</DialogTitle>
            <DialogDescription>
              Os dados preenchidos neste mês são trocados pelos de {previous ? monthName(previous.reference_month) : ''}. Prints e conclusão não são copiados.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmCopy(false)}>
              Cancelar
            </Button>
            <Button
              onClick={async () => {
                if (previous) await copy.mutateAsync({ analysisId: analysis.id, previousId: previous.id })
                setCopyVersion((v) => v + 1)
                setConfirmCopy(false)
              }}
            >
              Copiar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
