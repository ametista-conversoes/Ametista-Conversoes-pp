import { useQuery } from '@tanstack/react-query'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useClientMetrics } from '@/hooks/useMetrics'
import type { ConversationRecord, CycleRecord } from '@/hooks/useServiceReview'
import { formatDate } from '@/lib/format'
import { addDays, addMonths, monthName, todayIso } from '@/lib/metrics'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import { avgFirstResponse, beforeAfter } from '../../../supabase/functions/_shared/service-review.ts'

const card = 'rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6'

/** Parte 5: antes × depois — mês da revisão × mês seguinte à publicação,
 * mostrado quando o mês de medição fecha. */
export function BeforeAfterCard({ cycle, conversations }: { cycle: CycleRecord; conversations: ConversationRecord[] }) {
  const measure = cycle.measure_month
  const measureEnd = measure ? addDays(addMonths(measure, 1), -1) : null
  const closed = !!measureEnd && todayIso() > measureEnd
  const { data: before } = useClientMetrics(cycle.client_id, cycle.reference_month)
  const { data: after } = useClientMetrics(closed ? cycle.client_id : null, measure ?? undefined)
  // Tempo de 1ª resposta "depois": do ciclo do mês de medição, se houver.
  const { data: nextConvs } = useQuery({
    queryKey: ['service-review-next-cycle-convs', cycle.client_id, measure],
    enabled: closed,
    queryFn: async () => {
      const { data: next } = await supabase.from('service_review_cycles').select('id').eq('client_id', cycle.client_id).eq('reference_month', measure as string).maybeSingle()
      if (!next) return []
      const { data } = await supabase.from('service_review_conversations').select('loss_point, first_response_minutes').eq('cycle_id', next.id)
      return (data ?? []).map((c) => ({ loss_point: c.loss_point, first_response_minutes: c.first_response_minutes == null ? null : Number(c.first_response_minutes) }))
    },
  })

  if (!measure) return null
  if (!closed) {
    return (
      <Card className={card}>
        <CardHeader className="p-0">
          <CardTitle className="text-base">Resultado</CardTitle>
          <CardDescription>
            Antes × depois aparece quando {monthName(measure)} fechar (depois de {formatDate(measureEnd)}).
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }
  const rows = before
    ? beforeAfter(before.current.metrics, after?.current.metrics ?? null, { before: avgFirstResponse(conversations), after: avgFirstResponse(nextConvs ?? []) })
    : []
  const fmt = (v: number | null, unit: string) => (v == null ? '—' : unit === '%' ? `${v.toFixed(1).replace('.', ',')}%` : `${Math.round(v)} min`)

  return (
    <Card className={card}>
      <CardHeader className="p-0">
        <CardTitle className="text-base">Antes × depois</CardTitle>
        <CardDescription>
          {monthName(cycle.reference_month)} (antes) × {monthName(measure)} (depois do Roteiro v2)
        </CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto p-0 pt-4">
        <table className="w-full min-w-[420px] text-sm" data-testid="before-after">
          <thead>
            <tr className="border-b border-[#1A2540] text-left text-xs text-muted-foreground">
              <th className="py-2 pr-3 font-medium">Indicador</th>
              <th className="py-2 pr-3 font-medium">Antes</th>
              <th className="py-2 font-medium">Depois</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const better = r.before != null && r.after != null && r.after !== r.before && (r.after > r.before) === r.higherIsBetter
              const worse = r.before != null && r.after != null && r.after !== r.before && !better
              return (
                <tr key={r.label} className="border-b border-[#1A2540] last:border-0">
                  <td className="py-2 pr-3 text-muted-foreground">{r.label}</td>
                  <td className="py-2 pr-3 text-foreground">{fmt(r.before, r.unit)}</td>
                  <td className={cn('py-2 font-medium', better && 'text-emerald-400', worse && 'text-destructive', !better && !worse && 'text-foreground')}>{fmt(r.after, r.unit)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </CardContent>
    </Card>
  )
}
