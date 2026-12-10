import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useClientMetrics } from '@/hooks/useMetrics'
import type { ConversationRecord, CycleRecord } from '@/hooks/useServiceReview'
import { formatNumber, formatPercent } from '@/lib/format'
import { periodLabel } from '@/lib/metrics'
import { cn } from '@/lib/utils'
import { avgFirstResponse, lossSummary } from '../../../supabase/functions/_shared/service-review.ts'

const card = 'rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6'

/** Resumo automático do ciclo: pontos de perda (top 5), funil do mês pelo
 * módulo de métricas e tempo médio da 1ª resposta. */
export function CycleSummary({ cycle, conversations }: { cycle: CycleRecord; conversations: ConversationRecord[] }) {
  const { data } = useClientMetrics(cycle.client_id, cycle.reference_month)
  const m = data?.current.metrics
  const summary = lossSummary(conversations)
  const avg = avgFirstResponse(conversations)

  const funnel = [
    { label: 'Leads', value: m ? formatNumber(m.leads) : '—', key: 'leads' },
    { label: 'Agendados', value: m ? formatNumber(m.scheduled) : '—', key: 'scheduled' },
    { label: 'Vendas', value: m?.sales != null ? formatNumber(m.sales) : '—', key: 'sales' },
    { label: 'Lead → agendamento', value: formatPercent(m?.leadToScheduled ?? null), key: 'leadToScheduled' },
    { label: 'Lead → venda', value: formatPercent(m?.leadToSale ?? null), key: 'leadToSale' },
    { label: '1ª resposta (média)', value: avg == null ? '—' : `${Math.round(avg)} min`, key: 'firstResponse' },
  ]

  return (
    <div className="space-y-6">
      <Card className={card}>
        <CardHeader className="p-0">
          <CardTitle className="text-base">Onde as conversas morreram</CardTitle>
          <CardDescription>{conversations.length} conversa(s); os 5 maiores pontos em destaque.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 p-0 pt-4" data-testid="loss-summary">
          {summary.length === 0 && <p className="text-sm text-muted-foreground">Nenhum ponto de perda marcado ainda.</p>}
          {summary.map((s) => (
            <div key={s.point} className="space-y-1" data-point={s.point}>
              <div className="flex items-center justify-between text-sm">
                <span className={cn(s.top ? 'font-medium text-foreground' : 'text-muted-foreground')}>
                  {s.label}
                  {s.top && <span className="ml-2 rounded bg-purple-600/15 px-1.5 py-0.5 text-[10px] uppercase text-purple-400">top 5</span>}
                </span>
                <span className="text-muted-foreground">
                  {s.count} · {s.pct.toFixed(0)}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#1A2540]">
                <div className={cn('h-2 rounded-full', s.top ? 'bg-purple-600' : 'bg-slate-500')} style={{ width: `${s.pct}%` }} />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className={card}>
        <CardHeader className="p-0">
          <CardTitle className="text-base">Funil do mês</CardTitle>
          <CardDescription>{data ? periodLabel(data.current.period) : 'Carregando...'} · mesmo cálculo do Dashboard.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 p-0 pt-4 md:grid-cols-3">
          {funnel.map((f) => (
            <div key={f.key} className="rounded-lg border border-[#1A2540] p-3" data-metric={`review-${f.key}`}>
              <p className="text-xs text-muted-foreground">{f.label}</p>
              <p className="text-lg font-semibold text-foreground">{f.value}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
