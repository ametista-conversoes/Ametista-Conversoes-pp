import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Info, Plus, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { MonthYearPicker } from '@/components/reports/MonthYearPicker'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CompetitorList } from '@/components/competitors/CompetitorList'
import { MonthAnalysisPanel } from '@/components/competitors/MonthAnalysisPanel'
import {
  previousMonth,
  useCompetitorAnalyses,
  useCompetitors,
  useCreateAnalysis,
  useDeleteAnalysis,
  useDominacaoClients,
} from '@/hooks/useCompetitorAnalysis'
import { monthName, monthStart, todayIso } from '@/lib/metrics'
import { demoClientLabel, demoClientStyle } from '@/lib/status-styles'
import { NOT_PUBLIC_NOTE } from '../../../supabase/functions/_shared/competitor-compare.ts'

const statusStyle = {
  rascunho: 'border-amber-500/20 bg-amber-500/10 text-amber-400',
  publicada: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',
} as const

/** "Análise de concorrentes" (Portal do Gestor): só clientes Dominação.
 * O gestor cadastra os concorrentes e os dados deles à mão; o app traz os
 * dados do cliente e monta a comparação. */
export default function CompetitorAnalysis() {
  const [params, setParams] = useSearchParams()
  const { data: clients, isLoading } = useDominacaoClients()
  const clientId = params.get('cliente') ?? ''
  const selectClient = (id: string) => setParams((p) => {
    p.set('cliente', id)
    p.delete('mes')
    return p
  })

  useEffect(() => {
    if (!clientId && clients && clients.length === 1) selectClient(clients[0].id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clients, clientId])

  const client = clients?.find((c) => c.id === clientId) ?? null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Análise de concorrentes</h1>
          <p className="text-sm text-muted-foreground">Mensal, para clientes do plano Dominação.</p>
        </div>
        <div className="w-full sm:w-72">
          <Select value={clientId} onValueChange={selectClient}>
            <SelectTrigger aria-label="Cliente">
              <SelectValue placeholder={isLoading ? 'Carregando...' : 'Escolha um cliente Dominação'} />
            </SelectTrigger>
            <SelectContent>
              {(clients ?? []).map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                  {c.is_demo ? ` (${demoClientLabel.toLowerCase()})` : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {!isLoading && (clients ?? []).length === 0 && (
        <Card className="rounded-xl border border-[#1A2540] bg-[#131C31] p-6 text-sm text-muted-foreground">
          Nenhum cliente no plano Dominação.
        </Card>
      )}

      {client && <ClientCompetitorArea key={client.id} clientId={client.id} clientName={client.name} isDemo={client.is_demo} />}
    </div>
  )
}

function ClientCompetitorArea({ clientId, clientName, isDemo }: { clientId: string; clientName: string; isDemo: boolean }) {
  const [params, setParams] = useSearchParams()
  const { data: competitors } = useCompetitors(clientId)
  const { data: analyses } = useCompetitorAnalyses(clientId)
  const create = useCreateAnalysis()
  const remove = useDeleteAnalysis()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [newMonth, setNewMonth] = useState(todayIso().slice(0, 7))
  const [copyPrev, setCopyPrev] = useState(true)

  const selectedId = params.get('mes')
  // Sem mês escolhido: o mais recente que não é futuro (antes abria o mês
  // mais novo, mesmo um rascunho vazio de um mês que ainda não chegou).
  const selected = useMemo(() => {
    const list = analyses ?? []
    const found = list.find((x) => x.id === selectedId)
    if (found) return found
    const current = todayIso().slice(0, 7) + '-01'
    return list.find((x) => x.reference_month <= current) ?? list[0] ?? null
  }, [analyses, selectedId])
  const newMonthIso = `${newMonth}-01`
  const exists = analyses?.some((a) => a.reference_month === newMonthIso)
  const prevOfNew = analyses?.find((a) => a.reference_month === previousMonth(newMonthIso)) ?? null

  async function handleCreate() {
    const created = await create.mutateAsync({ clientId, month: monthStart(newMonthIso), copyFrom: copyPrev ? prevOfNew : null })
    setParams((p) => {
      p.set('mes', created.id)
      return p
    })
  }

  return (
    <div className="space-y-6">
      {isDemo && <Badge className={demoClientStyle}>{demoClientLabel}</Badge>}
      <p className="flex items-start gap-2 rounded-lg border border-[#1A2540] bg-[#131C31] p-3 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-purple-400" />
        {NOT_PUBLIC_NOTE}
      </p>

      <Tabs defaultValue="mes">
        <TabsList>
          <TabsTrigger value="mes">Análise do mês</TabsTrigger>
          <TabsTrigger value="concorrentes">Concorrentes</TabsTrigger>
        </TabsList>

        <TabsContent value="concorrentes" className="pt-4">
          <CompetitorList clientId={clientId} competitors={competitors ?? []} />
        </TabsContent>

        <TabsContent value="mes" className="space-y-6 pt-4">
          <Card className="rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6">
            <CardHeader className="p-0">
              <CardTitle className="text-base">Análises mensais</CardTitle>
              <CardDescription>Uma por mês de referência.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 p-0 pt-4">
              <div className="flex flex-wrap gap-2">
                {(analyses ?? []).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() =>
                      setParams((p) => {
                        p.set('mes', a.id)
                        return p
                      })
                    }
                    className={`rounded-lg border px-3 py-1.5 text-sm ${selected?.id === a.id ? 'border-purple-600/20 bg-purple-600/15 text-purple-400' : 'border-[#1A2540] text-muted-foreground hover:bg-[#1A2540]'}`}
                  >
                    {monthName(a.reference_month)} · {a.status === 'publicada' ? 'publicada' : 'rascunho'}
                  </button>
                ))}
                {(analyses ?? []).length === 0 && <p className="text-sm text-muted-foreground">Nenhuma análise ainda.</p>}
              </div>
              <div className="flex flex-wrap items-end gap-3 border-t border-[#1A2540] pt-4">
                <div className="space-y-1.5">
                  <Label>Mês de referência</Label>
                  <MonthYearPicker
                    year={Number(newMonth.slice(0, 4))}
                    month={Number(newMonth.slice(5, 7))}
                    onChange={(y, m) => setNewMonth(`${y}-${String(m).padStart(2, '0')}`)}
                  />
                </div>
                {prevOfNew && (
                  <label className="flex items-center gap-2 pb-2 text-sm">
                    <Checkbox checked={copyPrev} onCheckedChange={(v) => setCopyPrev(v === true)} />
                    Copiar do mês anterior
                  </label>
                )}
                <Button onClick={handleCreate} disabled={!newMonth || exists || create.isPending}>
                  <Plus className="mr-1 h-4 w-4" /> {exists ? 'Esse mês já existe' : 'Nova análise do mês'}
                </Button>
              </div>
            </CardContent>
          </Card>

          {selected && (
            <>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold text-foreground">{monthName(selected.reference_month)}</h2>
                <Badge className={statusStyle[selected.status]}>{selected.status === 'publicada' ? 'Publicada' : 'Rascunho'}</Badge>
                {selected.status === 'rascunho' && (
                  <Button size="sm" variant="ghost" className="ml-auto text-muted-foreground hover:text-destructive" onClick={() => setConfirmDelete(true)}>
                    <Trash2 className="mr-1 h-4 w-4" /> Apagar rascunho
                  </Button>
                )}
              </div>
              <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Apagar o rascunho de {monthName(selected.reference_month)}?</DialogTitle>
                    <DialogDescription>Os dados do mês, os prints e a conclusão deste rascunho são apagados e não dá para desfazer. Os concorrentes cadastrados continuam.</DialogDescription>
                  </DialogHeader>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setConfirmDelete(false)}>
                      Cancelar
                    </Button>
                    <Button
                      variant="destructive"
                      disabled={remove.isPending}
                      onClick={async () => {
                        await remove.mutateAsync(selected)
                        setConfirmDelete(false)
                        setParams((p) => {
                          p.delete('mes')
                          return p
                        })
                      }}
                    >
                      Apagar
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
              <MonthAnalysisPanel
                key={selected.id}
                analysis={selected}
                clientName={clientName}
                competitors={competitors ?? []}
                previous={analyses?.find((a) => a.reference_month === previousMonth(selected.reference_month)) ?? null}
              />
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
