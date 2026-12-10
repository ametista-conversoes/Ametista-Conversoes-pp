import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BellRing } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { supabase } from '@/lib/supabase'

type Kind = 'competitor_analysis' | 'service_review'

interface ReminderSetting {
  kind: Kind
  enabled: boolean
  day_of_month: number
  second_day_of_month: number | null
  frequency: 'mensal' | 'primeiro_mes'
}

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)

/** "Lembretes do gestor" (Configurações → Agência): push no celular e no
 * computador de admin/gestor. Análise de concorrentes (clientes Dominação) e
 * Revisão de atendimento (clientes Escala/Dominação; também vira pendência em
 * Atividades). */
export function ManagerRemindersCard() {
  const qc = useQueryClient()
  const { data, isLoading } = useQuery({
    queryKey: ['manager-reminder-settings'],
    queryFn: async () => {
      const { data, error } = await supabase.from('manager_reminder_settings').select('kind, enabled, day_of_month, second_day_of_month, frequency')
      if (error) throw error
      return (data ?? []) as ReminderSetting[]
    },
  })
  const save = useMutation({
    mutationFn: async ({ kind, ...patch }: Partial<ReminderSetting> & { kind: Kind }) => {
      const { error } = await supabase.from('manager_reminder_settings').update(patch).eq('kind', kind)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['manager-reminder-settings'] })
      toast.success('Lembrete atualizado.')
    },
    onError: () => toast.error('Não foi possível salvar o lembrete.'),
  })
  const competitor = data?.find((r) => r.kind === 'competitor_analysis')
  const review = data?.find((r) => r.kind === 'service_review')

  const daySelect = (value: number, disabled: boolean, label: string, onChange: (d: number) => void) => (
    <Select value={String(value)} disabled={disabled || save.isPending} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger className="h-8 w-20" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {DAYS.map((d) => (
          <SelectItem key={d} value={String(d)}>
            {d}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )

  return (
    <Card className="rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6">
      <CardHeader className="p-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <BellRing className="h-4 w-4 text-purple-400" />
          Lembretes do gestor
        </CardTitle>
        <CardDescription>Notificação push no celular e no computador de admins e gestores.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 p-0 pt-4">
        {isLoading || !competitor || !review ? (
          <p className="text-sm text-muted-foreground">Carregando...</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1A2540] p-3">
              <label className="flex items-center gap-2 text-sm text-foreground">
                <Checkbox
                  checked={competitor.enabled}
                  disabled={save.isPending}
                  onCheckedChange={(v) => save.mutate({ kind: 'competitor_analysis', enabled: v === true })}
                />
                Análise de concorrentes (clientes Dominação ativos)
              </label>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                Todo dia
                {daySelect(competitor.day_of_month, !competitor.enabled, 'Dia do mês do lembrete de análise de concorrentes', (d) =>
                  save.mutate({ kind: 'competitor_analysis', day_of_month: d }),
                )}
                do mês
              </div>
            </div>

            <div className="space-y-3 rounded-lg border border-[#1A2540] p-3">
              <label className="flex items-center gap-2 text-sm text-foreground">
                <Checkbox checked={review.enabled} disabled={save.isPending} onCheckedChange={(v) => save.mutate({ kind: 'service_review', enabled: v === true })} />
                Revisão de atendimento (clientes Escala e Dominação ativos; também vira pendência em Atividades)
              </label>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
                <span className="flex items-center gap-2">
                  Pedir as conversas: dia
                  {daySelect(review.day_of_month, !review.enabled, 'Dia de pedir as conversas', (d) => save.mutate({ kind: 'service_review', day_of_month: d }))}
                </span>
                <span className="flex items-center gap-2">
                  Revisar o roteiro: dia
                  {daySelect(review.second_day_of_month ?? 25, !review.enabled, 'Dia de revisar o roteiro', (d) => save.mutate({ kind: 'service_review', second_day_of_month: d }))}
                </span>
                <span className="flex items-center gap-2">
                  Frequência
                  <Select
                    value={review.frequency}
                    disabled={!review.enabled || save.isPending}
                    onValueChange={(v) => save.mutate({ kind: 'service_review', frequency: v as ReminderSetting['frequency'] })}
                  >
                    <SelectTrigger className="h-8 w-44" aria-label="Frequência do lembrete de revisão de atendimento">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="mensal">Mensal</SelectItem>
                      <SelectItem value="primeiro_mes">Só no 1º mês do cliente</SelectItem>
                    </SelectContent>
                  </Select>
                </span>
              </div>
            </div>
            {(competitor.day_of_month > 28 || review.day_of_month > 28 || (review.second_day_of_month ?? 0) > 28) && (
              <p className="text-xs text-muted-foreground">Em meses sem esse dia, o aviso sai no último dia do mês.</p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
