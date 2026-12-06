import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useUpdateAnalysis, type CompetitorAnalysisRecord, type CompetitorRecord } from '@/hooks/useCompetitorAnalysis'

interface MonthAnalysisPanelProps {
  analysis: CompetitorAnalysisRecord
  competitors: CompetitorRecord[]
  previous: CompetitorAnalysisRecord | null
}

/** Análise de um mês: melhor concorrente, dados, comparação e conclusão. */
export function MonthAnalysisPanel({ analysis, competitors }: MonthAnalysisPanelProps) {
  const update = useUpdateAnalysis()
  const active = competitors.filter((c) => c.active || c.id === analysis.best_competitor_id)
  const published = analysis.status === 'publicada'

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
              {active.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>
    </div>
  )
}
