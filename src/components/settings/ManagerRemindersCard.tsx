import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BellRing } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { supabase } from '@/lib/supabase'

interface ReminderSetting {
  kind: 'competitor_analysis'
  enabled: boolean
  day_of_month: number
}

/** "Lembretes do gestor" (Configurações → Agência): push no celular e no
 * computador de admin/gestor. Hoje: análise mensal de concorrentes, um aviso
 * por cliente Dominação ativo no dia escolhido. */
export function ManagerRemindersCard() {
  const qc = useQueryClient()
  const { data, isLoading } = useQuery({
    queryKey: ['manager-reminder-settings'],
    queryFn: async () => {
      const { data, error } = await supabase.from('manager_reminder_settings').select('kind, enabled, day_of_month')
      if (error) throw error
      return (data ?? []) as ReminderSetting[]
    },
  })
  const save = useMutation({
    mutationFn: async (patch: Partial<ReminderSetting>) => {
      const { error } = await supabase.from('manager_reminder_settings').update(patch).eq('kind', 'competitor_analysis')
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['manager-reminder-settings'] })
      toast.success('Lembrete atualizado.')
    },
    onError: () => toast.error('Não foi possível salvar o lembrete.'),
  })
  const competitor = data?.find((r) => r.kind === 'competitor_analysis')

  return (
    <Card className="rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6">
      <CardHeader className="p-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <BellRing className="h-4 w-4 text-purple-400" />
          Lembretes do gestor
        </CardTitle>
        <CardDescription>Notificação push no celular e no computador de admins e gestores.</CardDescription>
      </CardHeader>
      <CardContent className="p-0 pt-4">
        {isLoading || !competitor ? (
          <p className="text-sm text-muted-foreground">Carregando...</p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1A2540] p-3">
            <label className="flex items-center gap-2 text-sm text-foreground">
              <Checkbox checked={competitor.enabled} disabled={save.isPending} onCheckedChange={(v) => save.mutate({ enabled: v === true })} />
              Análise de concorrentes (clientes Dominação ativos)
            </label>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              Todo dia
              <Select
                value={String(competitor.day_of_month)}
                disabled={!competitor.enabled || save.isPending}
                onValueChange={(v) => save.mutate({ day_of_month: Number(v) })}
              >
                <SelectTrigger className="h-8 w-20" aria-label="Dia do mês do lembrete de análise de concorrentes">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                    <SelectItem key={d} value={String(d)}>
                      {d}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              do mês
            </div>
          </div>
        )}
        {competitor && competitor.day_of_month > 28 && (
          <p className="pt-2 text-xs text-muted-foreground">Em meses sem esse dia, o aviso sai no último dia do mês.</p>
        )}
      </CardContent>
    </Card>
  )
}
