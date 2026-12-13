import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Copy, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { MonthYearPicker } from '@/components/reports/MonthYearPicker'
import { CyclePanel } from '@/components/service-review/CyclePanel'
import { useCreateCycle, useCycles, useReviewClients, useUpdateReviewClient, type ReviewClient } from '@/hooks/useServiceReview'
import { monthName, todayIso } from '@/lib/metrics'
import { demoClientLabel, demoClientStyle, planLabels } from '@/lib/status-styles'
import { CYCLE_STATUS_LABEL, requestPrintsMessage } from '../../../supabase/functions/_shared/service-review.ts'
import { NICHES } from '../../../supabase/functions/_shared/niche.ts'

/** "Revisão de atendimento" (Portal do Gestor): só clientes Escala e
 * Dominação. O cliente não vê esta página; vê só o Roteiro v2 publicado. */
export default function ServiceReview() {
  const [params, setParams] = useSearchParams()
  const { data: clients, isLoading } = useReviewClients()
  const clientId = params.get('cliente') ?? ''
  const selectClient = (id: string) =>
    setParams((p) => {
      p.set('cliente', id)
      p.delete('ciclo')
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
          <h1 className="text-2xl font-semibold text-foreground">Revisão de atendimento</h1>
          <p className="text-sm text-muted-foreground">Revisão do roteiro de atendimento, para clientes Escala e Dominação.</p>
        </div>
        <div className="w-full sm:w-72">
          <Select value={clientId} onValueChange={selectClient}>
            <SelectTrigger aria-label="Cliente">
              <SelectValue placeholder={isLoading ? 'Carregando...' : 'Escolha um cliente Escala ou Dominação'} />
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
        <Card className="rounded-xl border border-[#1A2540] bg-[#131C31] p-6 text-sm text-muted-foreground">Nenhum cliente nos planos Escala ou Dominação.</Card>
      )}

      {client && <ClientArea key={client.id} client={client} />}
    </div>
  )
}

function ClientArea({ client }: { client: ReviewClient }) {
  const [params, setParams] = useSearchParams()
  const { data: cycles } = useCycles(client.id)
  const create = useCreateCycle()
  const updateClient = useUpdateReviewClient()
  const [newMonth, setNewMonth] = useState(todayIso().slice(0, 7))
  const [messageOpen, setMessageOpen] = useState(false)

  const selectedId = params.get('ciclo')
  // Sem mês escolhido: o mais recente que não é futuro (antes abria o mês
  // mais novo, mesmo um rascunho vazio de um mês que ainda não chegou).
  const selected = useMemo(() => {
    const list = cycles ?? []
    const found = list.find((x) => x.id === selectedId)
    if (found) return found
    const current = todayIso().slice(0, 7) + '-01'
    return list.find((x) => x.reference_month <= current) ?? list[0] ?? null
  }, [cycles, selectedId])
  const newMonthIso = `${newMonth}-01`
  const exists = cycles?.some((c) => c.reference_month === newMonthIso)
  const message = requestPrintsMessage(client.name.replace(/\s*\(demo\)\s*$/i, ''))

  async function handleCreate() {
    const created = await create.mutateAsync({ clientId: client.id, month: newMonthIso })
    setParams((p) => {
      p.set('ciclo', created.id)
      return p
    })
    setMessageOpen(true)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        {client.is_demo && <Badge className={demoClientStyle}>{demoClientLabel}</Badge>}
        {client.plan && <Badge className="border-purple-600/20 bg-purple-600/15 text-purple-400">{planLabels[client.plan] ?? client.plan}</Badge>}
      </div>

      <Card className="rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6">
        <CardHeader className="p-0">
          <CardTitle className="text-base">Cliente</CardTitle>
          <CardDescription>Usado pela C.A.S.S.I.E. ao sugerir as respostas.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-6 p-0 pt-4">
          <div className="flex items-center gap-2 text-sm">
            <Label>Nicho</Label>
            <Select value={client.segment ?? ''} onValueChange={(v) => updateClient.mutate({ id: client.id, segment: v })}>
              <SelectTrigger className="h-8 w-44" aria-label="Nicho do cliente">
                <SelectValue placeholder="Escolha" />
              </SelectTrigger>
              <SelectContent>
                {NICHES.map((n) => (
                  <SelectItem key={n.code} value={n.code}>
                    {n.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <Checkbox checked={client.allow_price_talk} onCheckedChange={(v) => updateClient.mutate({ id: client.id, allow_price_talk: v === true })} />
            Pode citar preço, desconto ou "grátis" nas respostas
          </label>
        </CardContent>
      </Card>

      <Card className="rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6">
        <CardHeader className="p-0">
          <CardTitle className="text-base">Ciclos de revisão</CardTitle>
          <CardDescription>Um por mês de referência.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 p-0 pt-4">
          <div className="flex flex-wrap gap-2">
            {(cycles ?? []).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() =>
                  setParams((p) => {
                    p.set('ciclo', c.id)
                    return p
                  })
                }
                className={`rounded-lg border px-3 py-1.5 text-sm ${selected?.id === c.id ? 'border-purple-600/20 bg-purple-600/15 text-purple-400' : 'border-[#1A2540] text-muted-foreground hover:bg-[#1A2540]'}`}
              >
                {monthName(c.reference_month)} · {CYCLE_STATUS_LABEL[c.status].toLowerCase()}
              </button>
            ))}
            {(cycles ?? []).length === 0 && <p className="text-sm text-muted-foreground">Nenhum ciclo ainda.</p>}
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
            <Button onClick={handleCreate} disabled={exists || create.isPending}>
              <Plus className="mr-1 h-4 w-4" /> {exists ? 'Esse mês já existe' : 'Novo ciclo'}
            </Button>
            <Button variant="outline" onClick={() => setMessageOpen(true)}>
              <Copy className="mr-1 h-4 w-4" /> Mensagem para pedir os prints
            </Button>
          </div>
        </CardContent>
      </Card>

      {selected && <CyclePanel key={selected.id} cycle={selected} client={client} />}

      <Dialog open={messageOpen} onOpenChange={setMessageOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mensagem para o cliente</DialogTitle>
            <DialogDescription>Copie e mande pelo WhatsApp para pedir os prints das conversas.</DialogDescription>
          </DialogHeader>
          <p className="whitespace-pre-line rounded-lg border border-[#1A2540] bg-background/40 p-3 text-sm text-foreground" data-testid="request-prints-message">
            {message}
          </p>
          <DialogFooter>
            <Button
              onClick={async () => {
                await navigator.clipboard.writeText(message)
                toast.success('Mensagem copiada.')
              }}
            >
              <Copy className="mr-1 h-4 w-4" /> Copiar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
