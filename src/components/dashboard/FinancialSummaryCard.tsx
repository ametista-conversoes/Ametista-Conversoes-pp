import { Wallet } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatCurrency, formatDate } from '@/lib/format'
import { periodLabel, type Metrics } from '@/lib/metrics'
import { cn } from '@/lib/utils'

interface FinancialSummaryCardProps {
  metrics: Metrics
  /** Próximo vencimento da mensalidade (AAAA-MM-DD), se houver plano. */
  nextFeeDue?: string | null
}

/** Resumo financeiro do período — todos os valores vêm de `computeMetrics`. */
export function FinancialSummaryCard({ metrics: m, nextFeeDue }: FinancialSummaryCardProps) {
  const rows = [
    { key: 'spend', label: 'Investimento em mídia', value: m.spend },
    { key: 'agencyFee', label: 'Mensalidade da agência', value: m.agencyFee },
    { key: 'totalCost', label: 'Gasto total', value: m.totalCost },
    { key: 'revenue', label: m.revenueEstimated ? 'Receita estimada' : 'Receita', value: m.revenue },
  ]

  return (
    <Card className="rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6">
      <CardHeader className="p-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Wallet className="h-4 w-4 text-purple-400" />
          Resumo financeiro
        </CardTitle>
        <p className="text-xs text-muted-foreground">{periodLabel(m.period)}</p>
      </CardHeader>
      <CardContent className="space-y-3 p-0 pt-4">
        {rows.map((row) => (
          <div key={row.key} className="flex items-center justify-between text-sm" data-metric={`financial-${row.key}`}>
            <span className="text-muted-foreground">{row.label}</span>
            <span className="font-medium text-foreground">
              {row.key === 'agencyFee' && m.agencyFeePending && m.agencyFeeDue ? (
                <span className="text-muted-foreground">
                  {formatCurrency(row.value)} · vence {formatDate(m.agencyFeeDue)}
                </span>
              ) : (
                formatCurrency(row.value)
              )}
            </span>
          </div>
        ))}
        <div className="flex items-center justify-between border-t border-[#1A2540] pt-3 text-sm" data-metric="financial-estimatedResult">
          <span className="text-muted-foreground">Resultado estimado</span>
          <span
            className={cn(
              'font-semibold',
              m.estimatedResult == null ? 'text-foreground' : m.estimatedResult >= 0 ? 'text-emerald-400' : 'text-destructive',
            )}
          >
            {formatCurrency(m.estimatedResult)}
          </span>
        </div>
        {nextFeeDue && <p className="text-xs text-muted-foreground">Próxima mensalidade: {formatDate(nextFeeDue)}</p>}
        <p className="pt-2 text-xs text-muted-foreground/70">
          Resultado estimado = receita − (investimento + mensalidade){m.agencyFeePending ? '; a mensalidade do mês só entra a partir do vencimento' : ''}. É uma estimativa: não considera impostos nem outros
          custos do negócio{m.revenueEstimated ? ', e a receita é estimada por vendas × ticket médio' : ''}.
        </p>
      </CardContent>
    </Card>
  )
}
