// Análise de concorrentes (Portal do Gestor) — leitura e escrita das tabelas
// `competitors`, `competitor_analyses`, `competitor_analysis_entries` e
// `competitor_prints` (RLS só admin/gestor), mais os valores automáticos do
// cliente (anúncios sincronizados, parcela de impressões, criativo aprovado).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { clientAdSummary, type ClientAdRow } from '../../supabase/functions/_shared/client-ads.ts'
import {
  clientAutoValues,
  copyEntryForNewMonth,
  pickEntryValues,
  weightedImpressionShare,
  type EntryValues,
} from '../../supabase/functions/_shared/competitor-compare.ts'
import { addMonths, monthPeriod, todayIso } from '@/lib/metrics'

export interface DominacaoClient {
  id: string
  name: string
  status: string
  is_demo: boolean
}

export interface CompetitorRecord {
  id: string
  client_id: string
  name: string
  instagram: string | null
  facebook_url: string | null
  site_url: string | null
  maps_url: string | null
  reason: string | null
  active: boolean
  created_at: string
}

export interface CompetitorAction {
  acao: string
  responsavel: string
  como_medir: string
}

export interface CompetitorAnalysisRecord {
  id: string
  client_id: string
  reference_month: string
  status: 'rascunho' | 'publicada'
  best_competitor_id: string | null
  alerts: string | null
  opportunities: string | null
  actions: CompetitorAction[]
  published_at: string | null
  manager_analysis_id: string | null
  created_at: string
  updated_at: string
}

export interface EntryRecord extends EntryValues {
  id: string
  analysis_id: string
  competitor_id: string | null
  notes: string | null
}

export interface PrintRecord {
  id: string
  analysis_id: string
  competitor_id: string
  storage_path: string
  kind: 'anuncio' | 'pagina'
  captured_on: string
  signedUrl: string | null
}

const PRINTS_BUCKET = 'competitor-prints'

/** Só clientes do plano Dominação — os outros nem aparecem na página. */
export function useDominacaoClients() {
  return useQuery({
    queryKey: ['competitor-dominacao-clients'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('clients')
        .select('id, name, status, is_demo')
        .eq('plan', 'dominacao')
        .neq('status', 'churned')
        .order('name')
      if (error) throw error
      return (data ?? []) as DominacaoClient[]
    },
  })
}

export function useCompetitors(clientId: string | null) {
  return useQuery({
    queryKey: ['competitors', clientId],
    enabled: !!clientId,
    queryFn: async () => {
      const { data, error } = await supabase.from('competitors').select('*').eq('client_id', clientId as string).order('created_at')
      if (error) throw error
      return (data ?? []) as CompetitorRecord[]
    },
  })
}

export type CompetitorInput = Omit<CompetitorRecord, 'id' | 'created_at'> & { id?: string }

export function useSaveCompetitor() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...input }: CompetitorInput) => {
      const { error } = id ? await supabase.from('competitors').update(input).eq('id', id) : await supabase.from('competitors').insert(input)
      if (error) throw error
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['competitors', v.client_id] }),
    onError: (e: Error) =>
      toast.error(e.message?.includes('Máximo de 5') ? 'Máximo de 5 concorrentes ativos. Desative um antes.' : 'Não foi possível salvar o concorrente.'),
  })
}

export function useCompetitorAnalyses(clientId: string | null) {
  return useQuery({
    queryKey: ['competitor-analyses', clientId],
    enabled: !!clientId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('competitor_analyses')
        .select('*')
        .eq('client_id', clientId as string)
        .order('reference_month', { ascending: false })
      if (error) throw error
      return (data ?? []) as CompetitorAnalysisRecord[]
    },
  })
}

/** Linhas do mês (concorrentes + cliente) de uma análise. */
export function useAnalysisEntries(analysisId: string | null) {
  return useQuery({
    queryKey: ['competitor-entries', analysisId],
    enabled: !!analysisId,
    queryFn: () => fetchEntries(analysisId as string),
  })
}

async function fetchEntries(analysisId: string): Promise<EntryRecord[]> {
  const { data, error } = await supabase.from('competitor_analysis_entries').select('*').eq('analysis_id', analysisId)
  if (error) throw error
  return ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
    ...pickEntryValues(r),
    id: r.id as string,
    analysis_id: r.analysis_id as string,
    competitor_id: (r.competitor_id as string | null) ?? null,
    notes: (r.notes as string | null) ?? null,
  }))
}

/** Cria a análise do mês. Com `copyFrom`, copia os dados do mês anterior
 * (todos os campos; prints e conclusão não). */
export function useCreateAnalysis() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ clientId, month, copyFrom }: { clientId: string; month: string; copyFrom?: CompetitorAnalysisRecord | null }) => {
      const { data: user } = await supabase.auth.getUser()
      const { data, error } = await supabase
        .from('competitor_analyses')
        .insert({
          client_id: clientId,
          reference_month: month,
          created_by: user.user?.id ?? null,
          best_competitor_id: copyFrom?.best_competitor_id ?? null,
        })
        .select('*')
        .single()
      if (error) throw error
      if (copyFrom) await copyEntries(copyFrom.id, data.id)
      return data as CompetitorAnalysisRecord
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['competitor-analyses', v.clientId] }),
    onError: () => toast.error('Não foi possível criar a análise do mês.'),
  })
}

async function copyEntries(fromAnalysisId: string, toAnalysisId: string) {
  const prev = await fetchEntries(fromAnalysisId)
  if (prev.length === 0) return
  const rows = prev.map((e) => ({ ...copyEntryForNewMonth(pickEntryValues(e)), analysis_id: toAnalysisId, competitor_id: e.competitor_id, notes: e.notes }))
  const { error } = await supabase.from('competitor_analysis_entries').insert(rows)
  if (error) throw error
}

/** "Copiar do mês anterior" numa análise já criada: sobrescreve as linhas
 * do mês com as do mês anterior. */
export function useCopyFromPrevious() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ analysisId, previousId }: { analysisId: string; previousId: string }) => {
      const { error } = await supabase.from('competitor_analysis_entries').delete().eq('analysis_id', analysisId)
      if (error) throw error
      await copyEntries(previousId, analysisId)
    },
    onSuccess: async (_d, v) => {
      await qc.invalidateQueries({ queryKey: ['competitor-entries', v.analysisId] })
      toast.success('Dados copiados do mês anterior.')
    },
    onError: () => toast.error('Não foi possível copiar do mês anterior.'),
  })
}

export function useUpdateAnalysis() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...patch }: Partial<CompetitorAnalysisRecord> & { id: string; client_id: string }) => {
      const { client_id: _ignored, ...rest } = patch
      const { error } = await supabase.from('competitor_analyses').update(rest).eq('id', id)
      if (error) throw error
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['competitor-analyses', v.client_id] }),
    onError: () => toast.error('Não foi possível salvar a análise.'),
  })
}

export function useSaveEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ analysisId, competitorId, values, notes }: { analysisId: string; competitorId: string | null; values: EntryValues; notes?: string | null }) => {
      let q = supabase.from('competitor_analysis_entries').select('id').eq('analysis_id', analysisId)
      q = competitorId ? q.eq('competitor_id', competitorId) : q.is('competitor_id', null)
      const { data: existing, error: findErr } = await q.maybeSingle()
      if (findErr) throw findErr
      const row = { ...values, notes: notes ?? null }
      const { error } = existing
        ? await supabase.from('competitor_analysis_entries').update(row).eq('id', existing.id)
        : await supabase.from('competitor_analysis_entries').insert({ ...row, analysis_id: analysisId, competitor_id: competitorId })
      if (error) throw error
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['competitor-entries', v.analysisId] }),
    onError: () => toast.error('Não foi possível salvar os dados.'),
  })
}

// ------------------------------------------------ valores automáticos do cliente
export interface ClientAuto {
  values: Partial<EntryValues>
  hasMeta: boolean
  hasGoogle: boolean
  oldestIsFirstSeen: boolean
  /** Sugestão para a oferta principal: o criativo aprovado mais recente. */
  offerSuggestion: string | null
}

/** Dados que o app já tem do cliente para o mês de referência. */
export async function fetchClientAuto(clientId: string, referenceMonth: string, today: string = todayIso()): Promise<ClientAuto> {
  const period = monthPeriod(referenceMonth, today)
  const [conns, ads, snaps, creative] = await Promise.all([
    supabase.from('digital_asset_connections').select('provider, digital_assets!inner(client_id)').eq('digital_assets.client_id', clientId),
    supabase.from('client_ads').select('channel, format, active, started_at, started_is_first_seen').eq('client_id', clientId),
    supabase
      .from('campaign_performance_snapshots')
      .select('impressions, search_impression_share')
      .eq('client_id', clientId)
      .eq('channel', 'google_ads')
      .gte('snapshot_date', period.start)
      .lte('snapshot_date', period.end),
    supabase
      .from('catalog_entries')
      .select('conteudo')
      .eq('client_id', clientId)
      .eq('catalog_type', 'criativo')
      .eq('tipo', 'texto')
      .eq('status', 'aprovado_implementado')
      .order('created_at', { ascending: false })
      .limit(1),
  ])
  for (const r of [conns, ads, snaps, creative]) if (r.error) throw r.error
  const providers = new Set(((conns.data ?? []) as Array<{ provider: string }>).map((c) => c.provider))
  const adRows = (ads.data ?? []) as ClientAdRow[]
  const hasMeta = providers.has('meta_ads') || adRows.some((a) => a.channel === 'meta_ads')
  const hasGoogle = providers.has('google_ads') || adRows.some((a) => a.channel === 'google_ads')
  const summary = clientAdSummary(adRows, referenceMonth, period.end)
  const share = weightedImpressionShare(
    ((snaps.data ?? []) as Array<{ impressions: number; search_impression_share: number | null }>).map((s) => ({
      impressions: Number(s.impressions ?? 0),
      search_impression_share: s.search_impression_share == null ? null : Number(s.search_impression_share),
    })),
  )
  const offer = ((creative.data ?? []) as Array<{ conteudo: string }>)[0]?.conteudo ?? null
  return {
    values: clientAutoValues(summary, { hasMeta, hasGoogle, impressionShare: share }),
    hasMeta,
    hasGoogle,
    oldestIsFirstSeen: summary.oldestIsFirstSeen,
    offerSuggestion: offer ? offer.split('\n')[0].slice(0, 140) : null,
  }
}

export function useClientAuto(clientId: string | null, referenceMonth: string | null) {
  return useQuery({
    queryKey: ['competitor-client-auto', clientId, referenceMonth],
    enabled: !!clientId && !!referenceMonth,
    queryFn: () => fetchClientAuto(clientId as string, referenceMonth as string),
  })
}

// ------------------------------------------------ prints
export function usePrints(analysisId: string | null) {
  return useQuery({
    queryKey: ['competitor-prints', analysisId],
    enabled: !!analysisId,
    queryFn: async () => {
      const { data, error } = await supabase.from('competitor_prints').select('*').eq('analysis_id', analysisId as string).order('created_at')
      if (error) throw error
      const rows = (data ?? []) as Omit<PrintRecord, 'signedUrl'>[]
      if (rows.length === 0) return [] as PrintRecord[]
      const { data: signed } = await supabase.storage.from(PRINTS_BUCKET).createSignedUrls(
        rows.map((r) => r.storage_path),
        60 * 30,
      )
      return rows.map((r, i) => ({ ...r, signedUrl: signed?.[i]?.signedUrl ?? null }))
    },
  })
}

export function useUploadPrint() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ clientId, analysisId, competitorId, kind, capturedOn, file }: { clientId: string; analysisId: string; competitorId: string; kind: 'anuncio' | 'pagina'; capturedOn: string; file: File }) => {
      const ext = (file.name.split('.').pop() ?? 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png'
      const path = `${clientId}/${analysisId}/${competitorId}-${crypto.randomUUID()}.${ext}`
      const { error: upErr } = await supabase.storage.from(PRINTS_BUCKET).upload(path, file, { contentType: file.type })
      if (upErr) throw upErr
      const { error } = await supabase.from('competitor_prints').insert({ analysis_id: analysisId, competitor_id: competitorId, storage_path: path, kind, captured_on: capturedOn })
      if (error) {
        await supabase.storage.from(PRINTS_BUCKET).remove([path])
        throw error
      }
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['competitor-prints', v.analysisId] }),
    onError: () => toast.error('Não foi possível enviar o print (PNG, JPG ou WEBP, até 10 MB).'),
  })
}

export function useDeletePrint() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (print: PrintRecord) => {
      const { error } = await supabase.from('competitor_prints').delete().eq('id', print.id)
      if (error) throw error
      await supabase.storage.from(PRINTS_BUCKET).remove([print.storage_path])
    },
    onSuccess: (_d, p) => qc.invalidateQueries({ queryKey: ['competitor-prints', p.analysis_id] }),
    onError: () => toast.error('Não foi possível apagar o print.'),
  })
}

/** Mês anterior (AAAA-MM-01) de um mês de referência. */
export const previousMonth = (month: string) => addMonths(month, -1)
