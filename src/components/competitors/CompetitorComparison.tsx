import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { CompetitorRecord } from '@/hooks/useCompetitorAnalysis'
import { cn } from '@/lib/utils'
import { AD_FORMAT_LABEL, type AdFormat } from '../../../supabase/functions/_shared/client-ads.ts'
import { compareEntries, leaderCount, monthChanges, type EntryValues, type Leader } from '../../../supabase/functions/_shared/competitor-compare.ts'

const leaderStyle: Record<Exclude<Leader, null>, string> = {
  cliente: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
  concorrente: 'border-amber-500/20 bg-amber-500/10 text-amber-400',
  empate: 'border-slate-500/20 bg-slate-500/10 text-slate-400',
}
const leaderLabel: Record<Exclude<Leader, null>, string> = { cliente: 'Cliente', concorrente: 'Concorrente', empate: 'Empate' }

interface CompetitorComparisonProps {
  clientValues: EntryValues
  competitors: CompetitorRecord[]
  bestCompetitorId: string | null
  entryOf: (competitorId: string) => EntryValues | null
  previousEntryOf: (competitorId: string) => EntryValues | null
}

const card = 'rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6'
const n = (v: number | null, suffix = '') => (v == null ? '—' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}${suffix}`)

/** Comparação automática (Parte 3): cliente × melhor concorrente, mudanças
 * desde o mês anterior e visão rápida de todos os concorrentes. */
export function CompetitorComparison({ clientValues, competitors, bestCompetitorId, entryOf, previousEntryOf }: CompetitorComparisonProps) {
  // A tabela compara com o "melhor concorrente do mês" por padrão, mas dá para
  // escolher qualquer outro (só muda a visão; não muda o campo salvo).
  const [compareId, setCompareId] = useState<string | null>(null)
  const best = competitors.find((c) => c.id === (compareId ?? bestCompetitorId)) ?? competitors.find((c) => entryOf(c.id)) ?? null
  const bestValues = best ? entryOf(best.id) : null
  const scoreOf = (id: string) => {
    const v = entryOf(id)
    return v ? leaderCount(compareEntries(clientValues, v)) : null
  }
  const rows = best && bestValues ? compareEntries(clientValues, bestValues) : []
  const score = leaderCount(rows)

  const quick: Array<{ id: string | null; name: string; v: EntryValues | null; isClient: boolean }> = [
    { id: null as string | null, name: 'Cliente', v: clientValues, isClient: true },
    ...competitors.map((c) => ({ id: c.id as string | null, name: c.name, v: entryOf(c.id), isClient: false })),
  ]

  return (
    <div className="space-y-6">
      <Card className={card}>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 p-0">
          <div>
          <CardTitle className="text-base">Cliente × {best ? best.name : 'concorrente'}</CardTitle>
          <CardDescription>
            {best
              ? `À frente: cliente em ${score.cliente}, concorrente em ${score.concorrente}, empate em ${score.empate}. Campos de texto só lado a lado.`
              : 'Preencha os dados de um concorrente para ver a comparação.'}
          </CardDescription>
          </div>
          {competitors.length > 0 && (
            <Select value={best?.id ?? ''} onValueChange={setCompareId}>
              <SelectTrigger className="h-8 w-56" aria-label="Comparar com">
                <SelectValue placeholder="Comparar com" />
              </SelectTrigger>
              <SelectContent>
                {competitors.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                    {c.id === bestCompetitorId ? ' (melhor do mês)' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </CardHeader>
        {best && (
          <CardContent className="overflow-x-auto p-0 pt-4">
            <table className="w-full min-w-[560px] text-sm" data-testid="competitor-comparison">
              <thead>
                <tr className="border-b border-[#1A2540] text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Campo</th>
                  <th className="py-2 pr-3 font-medium">Cliente</th>
                  <th className="py-2 pr-3 font-medium">{best.name}</th>
                  <th className="py-2 font-medium">Quem está na frente</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} className="border-b border-[#1A2540] align-top last:border-0" data-row={r.key}>
                    <td className="py-2 pr-3 text-muted-foreground">
                      {r.label}
                      {r.note && <p className="pt-1 text-xs text-amber-400">{r.note}</p>}
                    </td>
                    <td className="py-2 pr-3 text-foreground">{r.client}</td>
                    <td className="py-2 pr-3 text-foreground">{r.competitor}</td>
                    <td className="py-2">
                      {r.leader ? <Badge className={leaderStyle[r.leader]}>{leaderLabel[r.leader]}</Badge> : <span className="text-xs text-muted-foreground">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        )}
      </Card>

      <Card className={card}>
        <CardHeader className="p-0">
          <CardTitle className="text-base">Mudanças desde o mês anterior</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 p-0 pt-4">
          {competitors.map((c) => {
            const cur = entryOf(c.id)
            const prev = previousEntryOf(c.id)
            const changes = cur ? monthChanges(prev, cur) : []
            return (
              <div key={c.id} className="text-sm" data-testid={`changes-${c.id}`}>
                <p className="font-medium text-foreground">{c.name}</p>
                {!prev ? (
                  <p className="text-xs text-muted-foreground">Sem dados do mês anterior.</p>
                ) : changes.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Nada mudou nos campos preenchidos.</p>
                ) : (
                  <ul className="list-disc pl-5 text-muted-foreground marker:text-purple-400">
                    {changes.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                )}
              </div>
            )
          })}
        </CardContent>
      </Card>

      <Card className={card}>
        <CardHeader className="p-0">
          <CardTitle className="text-base">Visão rápida</CardTitle>
          <CardDescription>Todos os concorrentes ativos, campos 1 a 5 e 8.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0 pt-4">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-[#1A2540] text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Quem</th>
                <th className="py-2 pr-3 font-medium">Anúncios Meta</th>
                <th className="py-2 pr-3 font-medium">Google</th>
                <th className="py-2 pr-3 font-medium">Formatos</th>
                <th className="py-2 pr-3 font-medium">Novos no mês</th>
                <th className="py-2 pr-3 font-medium">Mais antigo</th>
                <th className="py-2 pr-3 font-medium">Google Maps</th>
                <th className="py-2 font-medium">À frente do cliente em</th>
              </tr>
            </thead>
            <tbody>
              {quick.map(({ id, name, v, isClient }) => (
                <tr key={name} className={cn('border-b border-[#1A2540] last:border-0', isClient && 'text-purple-300')}>
                  <td className="py-2 pr-3 font-medium">{name}</td>
                  <td className="py-2 pr-3">{n(v?.meta_active_ads ?? null)}</td>
                  <td className="py-2 pr-3">{v?.google_advertises == null ? '—' : v.google_advertises ? `Sim (${n(v.google_ads_count)})` : 'Não'}</td>
                  <td className="py-2 pr-3">{v && v.formats.length ? v.formats.map((f) => AD_FORMAT_LABEL[f as AdFormat] ?? f).join(', ') : '—'}</td>
                  <td className="py-2 pr-3">{n(v?.new_ads_month ?? null)}</td>
                  <td className="py-2 pr-3">{n(v?.oldest_ad_days ?? null, ' dias')}</td>
                  <td className="py-2 pr-3">
                    {v?.maps_rating == null ? '—' : `${n(v.maps_rating)} ★`} {v?.maps_reviews != null ? `(${n(v.maps_reviews)})` : ''}
                  </td>
                  <td className="py-2">{isClient || !id ? '' : scoreOf(id) ? `${scoreOf(id)!.concorrente} campos` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
