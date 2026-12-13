// Revisão de atendimento (Portal do Gestor) — ciclos, conversas, prints,
// histórico e respostas geradas. RLS só admin/gestor em tudo.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import type { CycleStatus, FinalLabel, LossPoint, Segment } from '../../supabase/functions/_shared/service-review.ts'

const PRINTS_BUCKET = 'service-review-prints'

export interface ReviewClient {
  id: string
  name: string
  plan: string | null
  is_demo: boolean
  segment: Segment | null
  allow_price_talk: boolean
  contract_start_date: string | null
}

export interface CycleRecord {
  id: string
  client_id: string
  reference_month: string
  status: CycleStatus
  current_quick_replies: string | null
  process_changes: string | null
  next_month_goal: string | null
  measure_month: string | null
  published_at: string | null
  roteiro_file_id: string | null
  manager_analysis_id: string | null
  closed_at: string | null
  prints_deleted_at: string | null
  created_at: string
}

export interface ConversationRecord {
  id: string
  cycle_id: string
  position: number
  final_label: FinalLabel | null
  first_response_minutes: number | null
  loss_point: LossPoint | null
  loss_point_other: string | null
  lead_question: string | null
  clinic_answer: string | null
  notes: string | null
}

export interface ReviewPrint {
  id: string
  conversation_id: string
  storage_path: string
  signedUrl: string | null
}

export interface HistoryRecord {
  id: string
  event: string
  details: Record<string, unknown>
  created_at: string
}

export interface ResponseRecord {
  id: string
  cycle_id: string
  loss_point: LossPoint
  shortcut: string
  message: string
  why: string | null
  process_recommendation: string | null
  status: 'rascunho' | 'aprovada' | 'descartada'
  created_at: string
}

/** Só clientes Escala e Dominação — os outros nem aparecem. */
export function useReviewClients() {
  return useQuery({
    queryKey: ['service-review-clients'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('clients')
        .select('id, name, plan, is_demo, segment, allow_price_talk, contract_start_date')
        .in('plan', ['escala', 'dominacao'])
        .neq('status', 'churned')
        .order('name')
      if (error) throw error
      return (data ?? []) as ReviewClient[]
    },
  })
}

export function useUpdateReviewClient() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...patch }: Partial<ReviewClient> & { id: string }) => {
      const { error } = await supabase.from('clients').update(patch).eq('id', id)
      if (error) throw error
    },
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ['service-review-clients'] })
      qc.invalidateQueries({ queryKey: ['manager-client', v.id] })
      qc.invalidateQueries({ queryKey: ['manager-clients'] })
      qc.invalidateQueries({ queryKey: ['client'] })
    },
    onError: () => toast.error('Não foi possível salvar o cliente.'),
  })
}

export function useCycles(clientId: string | null) {
  return useQuery({
    queryKey: ['service-review-cycles', clientId],
    enabled: !!clientId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('service_review_cycles')
        .select('*')
        .eq('client_id', clientId as string)
        .order('reference_month', { ascending: false })
      if (error) throw error
      return (data ?? []) as CycleRecord[]
    },
  })
}

export function useCreateCycle() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ clientId, month }: { clientId: string; month: string }) => {
      const { data: user } = await supabase.auth.getUser()
      const { data, error } = await supabase
        .from('service_review_cycles')
        .insert({ client_id: clientId, reference_month: month, created_by: user.user?.id ?? null })
        .select('*')
        .single()
      if (error) throw error
      return data as CycleRecord
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['service-review-cycles', v.clientId] }),
    onError: () => toast.error('Não foi possível criar o ciclo.'),
  })
}

export function useUpdateCycle() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...patch }: Partial<CycleRecord> & { id: string; client_id: string }) => {
      const { client_id: _c, ...rest } = patch
      const { error } = await supabase.from('service_review_cycles').update(rest).eq('id', id)
      if (error) throw error
    },
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ['service-review-cycles', v.client_id] })
      qc.invalidateQueries({ queryKey: ['service-review-history', v.id] })
    },
    onError: () => toast.error('Não foi possível salvar o ciclo.'),
  })
}

/** Apaga um ciclo (com conversas, prints e respostas). Publicado não apaga. */
export function useDeleteCycle() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (cycle: CycleRecord) => {
      if (cycle.published_at) throw new Error('Ciclo com roteiro publicado não pode ser apagado.')
      const { data: prints } = await supabase.from('service_review_prints').select('storage_path').eq('cycle_id', cycle.id)
      const paths = ((prints ?? []) as Array<{ storage_path: string }>).map((p) => p.storage_path)
      if (paths.length) await supabase.storage.from(PRINTS_BUCKET).remove(paths)
      const { error } = await supabase.from('service_review_cycles').delete().eq('id', cycle.id)
      if (error) throw error
    },
    onSuccess: (_d, c) => {
      qc.invalidateQueries({ queryKey: ['service-review-cycles', c.client_id] })
      toast.success('Ciclo apagado.')
    },
    onError: (e: Error) => toast.error(e.message || 'Não foi possível apagar o ciclo.'),
  })
}

export function useConversations(cycleId: string | null) {
  return useQuery({
    queryKey: ['service-review-conversations', cycleId],
    enabled: !!cycleId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('service_review_conversations')
        .select('*')
        .eq('cycle_id', cycleId as string)
        .order('position')
        .order('created_at')
      if (error) throw error
      return ((data ?? []) as ConversationRecord[]).map((c) => ({
        ...c,
        first_response_minutes: c.first_response_minutes == null ? null : Number(c.first_response_minutes),
      }))
    },
  })
}

export type ConversationInput = Omit<ConversationRecord, 'id' | 'position'> & { id?: string }

export function useSaveConversation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...input }: ConversationInput): Promise<string> => {
      if (id) {
        const { error } = await supabase.from('service_review_conversations').update(input).eq('id', id)
        if (error) throw error
        return id
      }
      const { count } = await supabase.from('service_review_conversations').select('id', { count: 'exact', head: true }).eq('cycle_id', input.cycle_id)
      const { data, error } = await supabase
        .from('service_review_conversations')
        .insert({ ...input, position: (count ?? 0) + 1 })
        .select('id')
        .single()
      if (error) throw error
      return data.id as string
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['service-review-conversations', v.cycle_id] }),
    onError: () => toast.error('Não foi possível salvar a conversa.'),
  })
}

export function useDeleteConversation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (c: ConversationRecord) => {
      const { data: prints } = await supabase.from('service_review_prints').select('storage_path').eq('conversation_id', c.id)
      const paths = ((prints ?? []) as Array<{ storage_path: string }>).map((p) => p.storage_path)
      if (paths.length) await supabase.storage.from(PRINTS_BUCKET).remove(paths)
      const { error } = await supabase.from('service_review_conversations').delete().eq('id', c.id)
      if (error) throw error
    },
    onSuccess: (_d, c) => {
      qc.invalidateQueries({ queryKey: ['service-review-conversations', c.cycle_id] })
      qc.invalidateQueries({ queryKey: ['service-review-prints', c.cycle_id] })
    },
    onError: () => toast.error('Não foi possível apagar a conversa.'),
  })
}

export function useReviewPrints(cycleId: string | null) {
  return useQuery({
    queryKey: ['service-review-prints', cycleId],
    enabled: !!cycleId,
    queryFn: async () => {
      const { data, error } = await supabase.from('service_review_prints').select('id, conversation_id, storage_path').eq('cycle_id', cycleId as string).order('created_at')
      if (error) throw error
      const rows = (data ?? []) as Omit<ReviewPrint, 'signedUrl'>[]
      if (rows.length === 0) return [] as ReviewPrint[]
      const { data: signed } = await supabase.storage.from(PRINTS_BUCKET).createSignedUrls(
        rows.map((r) => r.storage_path),
        60 * 30,
      )
      return rows.map((r, i) => ({ ...r, signedUrl: signed?.[i]?.signedUrl ?? null }))
    },
  })
}

export function useUploadReviewPrint() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ clientId, cycleId, conversationId, file }: { clientId: string; cycleId: string; conversationId: string; file: File }) => {
      const ext = (file.name.split('.').pop() ?? 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png'
      const path = `${clientId}/${cycleId}/${conversationId}-${crypto.randomUUID()}.${ext}`
      const { error: upErr } = await supabase.storage.from(PRINTS_BUCKET).upload(path, file, { contentType: file.type })
      if (upErr) throw upErr
      const { error } = await supabase.from('service_review_prints').insert({ cycle_id: cycleId, conversation_id: conversationId, storage_path: path })
      if (error) {
        await supabase.storage.from(PRINTS_BUCKET).remove([path])
        throw error
      }
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['service-review-prints', v.cycleId] }),
    onError: () => toast.error('Não foi possível enviar o print (PNG, JPG ou WEBP, até 10 MB).'),
  })
}

export function useDeleteReviewPrint() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ print, cycleId }: { print: ReviewPrint; cycleId: string }) => {
      const { error } = await supabase.from('service_review_prints').delete().eq('id', print.id)
      if (error) throw error
      await supabase.storage.from(PRINTS_BUCKET).remove([print.storage_path])
      return cycleId
    },
    onSuccess: (cycleId) => qc.invalidateQueries({ queryKey: ['service-review-prints', cycleId] }),
    onError: () => toast.error('Não foi possível apagar o print.'),
  })
}

export function useCycleHistory(cycleId: string | null) {
  return useQuery({
    queryKey: ['service-review-history', cycleId],
    enabled: !!cycleId,
    queryFn: async () => {
      const { data, error } = await supabase.from('service_review_history').select('id, event, details, created_at').eq('cycle_id', cycleId as string).order('created_at')
      if (error) throw error
      return (data ?? []) as HistoryRecord[]
    },
  })
}

export function useResponses(cycleId: string | null) {
  return useQuery({
    queryKey: ['service-review-responses', cycleId],
    enabled: !!cycleId,
    queryFn: async () => {
      const { data, error } = await supabase.from('service_review_responses').select('*').eq('cycle_id', cycleId as string).order('created_at')
      if (error) throw error
      return (data ?? []) as ResponseRecord[]
    },
  })
}

export function useUpdateResponse() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, cycle_id, ...patch }: Partial<ResponseRecord> & { id: string; cycle_id: string }) => {
      const { error } = await supabase.from('service_review_responses').update(patch).eq('id', id)
      if (error) throw error
      return cycle_id
    },
    onSuccess: (cycleId) => qc.invalidateQueries({ queryKey: ['service-review-responses', cycleId] }),
    onError: () => toast.error('Não foi possível salvar a resposta.'),
  })
}

/** Publicar o Roteiro v2: sobe o PDF para os Arquivos do cliente, registra
 * a seção "Roteiro de atendimento" na Análise do Gestor que cobre a data de
 * hoje (cria um rascunho dela se não existir), marca o ciclo como "roteiro
 * publicado" e define o mês de medição (o seguinte). O push ao cliente sai
 * pelo cron de notificações. */
export function usePublishScript() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({
      cycle,
      client,
      pdf,
      fileName,
      analysisText,
      processChanges,
      goal,
    }: {
      cycle: CycleRecord
      client: ReviewClient
      pdf: Blob
      fileName: string
      analysisText: string
      processChanges: string | null
      goal: string | null
    }) => {
      const path = `${client.id}/${Date.now()}-${fileName}`
      const { error: upErr } = await supabase.storage.from('client-files').upload(path, pdf, { contentType: 'application/pdf' })
      if (upErr) throw upErr
      const { data: file, error: fileErr } = await supabase
        .from('file_items')
        .insert({ name: fileName, client_id: client.id, folder: 'Roteiro de atendimento', file_url: path, file_type: 'application/pdf', status: 'approved' })
        .select('id')
        .single()
      if (fileErr) throw fileErr

      const today = new Date()
      const todayStr = today.toISOString().slice(0, 10)
      const { data: covering } = await supabase
        .from('manager_analyses')
        .select('id, extra_fields')
        .eq('client_id', client.id)
        .lte('period_start', todayStr)
        .gte('period_end', todayStr)
        .order('period_end', { ascending: true })
        .limit(1)
      let managerAnalysisId: string
      const existing = (covering ?? [])[0] as { id: string; extra_fields: Record<string, unknown> | null } | undefined
      if (existing) {
        const { error } = await supabase
          .from('manager_analyses')
          .update({ extra_fields: { ...(existing.extra_fields ?? {}), roteiro_atendimento: analysisText } })
          .eq('id', existing.id)
        if (error) throw error
        managerAnalysisId = existing.id
      } else {
        const { resolveAnalysisPeriod } = await import('@/lib/manager-analysis')
        const plan = (client.plan === 'dominacao' ? 'dominacao' : 'escala') as 'escala' | 'dominacao'
        const period = resolveAnalysisPeriod(plan, 'periodica', today)
        const { data: user } = await supabase.auth.getUser()
        const { data, error } = await supabase
          .from('manager_analyses')
          .insert({
            client_id: client.id,
            period_start: period.periodStart,
            period_end: period.periodEnd,
            tipo: 'periodica',
            status: 'rascunho',
            created_by: user.user?.id ?? null,
            extra_fields: { roteiro_atendimento: analysisText },
          })
          .select('id')
          .single()
        if (error) throw error
        managerAnalysisId = data.id
      }

      const measureMonth = new Date(Date.UTC(today.getFullYear(), today.getMonth() + 1, 1)).toISOString().slice(0, 10)
      const { error } = await supabase
        .from('service_review_cycles')
        .update({
          status: 'roteiro_publicado',
          published_at: new Date().toISOString(),
          roteiro_file_id: file.id,
          manager_analysis_id: managerAnalysisId,
          measure_month: measureMonth,
          process_changes: processChanges,
          next_month_goal: goal,
        })
        .eq('id', cycle.id)
      if (error) throw error
      await supabase.from('service_review_history').insert({ cycle_id: cycle.id, event: 'roteiro_publicado', details: { arquivo: fileName } })
      return { createdAnalysis: !existing }
    },
    onSuccess: (r, v) => {
      qc.invalidateQueries({ queryKey: ['service-review-cycles', v.client.id] })
      qc.invalidateQueries({ queryKey: ['service-review-history', v.cycle.id] })
      toast.success(
        r.createdAnalysis
          ? 'Roteiro publicado em Arquivos. Criei o rascunho da Análise do Gestor do período com a seção do roteiro.'
          : 'Roteiro publicado em Arquivos e registrado na Análise do Gestor do período.',
      )
    },
    onError: (e: Error) => toast.error(e.message || 'Não foi possível publicar o roteiro.'),
  })
}
