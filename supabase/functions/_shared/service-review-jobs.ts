// Revisão de atendimento — tarefas diárias (função `metrics`, rota /daily):
// 1. avança "roteiro publicado" → "medindo resultado" quando começa o mês de
//    medição, e "medindo resultado" → "encerrado" quando ele fecha;
// 2. LGPD: apaga os prints 90 dias depois de o ciclo encerrar (pela API do
//    Storage), guarda só os textos e registra no histórico.
import { addDays, addMonths, monthStart, todayIso } from './metrics.ts'

// Tipo mínimo do cliente do Supabase (o arquivo também roda no front/testes,
// que não resolvem o import `jsr:`).
// deno-lint-ignore no-explicit-any
type SupabaseClient = { from: (table: string) => any; storage: { from: (bucket: string) => any } }

export const PRINT_RETENTION_DAYS = 90
const BUCKET = 'service-review-prints'

/** Próximo status automático de um ciclo publicado, ou null. */
export function automaticStatus(
  c: { status: string; measure_month: string | null },
  today: string,
): 'medindo_resultado' | 'encerrado' | null {
  if (!c.measure_month) return null
  const measureEnd = addDays(addMonths(c.measure_month, 1), -1)
  if (c.status === 'roteiro_publicado' && today >= monthStart(c.measure_month)) return today > measureEnd ? 'encerrado' : 'medindo_resultado'
  if (c.status === 'medindo_resultado' && today > measureEnd) return 'encerrado'
  return null
}

/** Ciclo encerrado há mais de 90 dias e com prints ainda guardados. */
export const printsExpired = (closedAt: string | null, today: string) =>
  !!closedAt && addDays(closedAt.slice(0, 10), PRINT_RETENTION_DAYS) <= today

export async function runServiceReviewJobs(db: SupabaseClient, today: string = todayIso()) {
  let advanced = 0
  let purgedCycles = 0
  let purgedPrints = 0

  const { data: published, error } = await db
    .from('service_review_cycles')
    .select('id, status, measure_month')
    .in('status', ['roteiro_publicado', 'medindo_resultado'])
  if (error) throw error
  for (const c of (published ?? []) as Array<{ id: string; status: string; measure_month: string | null }>) {
    const next = automaticStatus(c, today)
    if (!next) continue
    const patch = next === 'encerrado' ? { status: next, closed_at: new Date().toISOString() } : { status: next }
    const { error: upErr } = await db.from('service_review_cycles').update(patch).eq('id', c.id)
    if (upErr) throw upErr
    advanced++
  }

  const { data: closed, error: closedErr } = await db
    .from('service_review_cycles')
    .select('id, closed_at')
    .eq('status', 'encerrado')
    .is('prints_deleted_at', null)
  if (closedErr) throw closedErr
  for (const c of (closed ?? []) as Array<{ id: string; closed_at: string | null }>) {
    if (!printsExpired(c.closed_at, today)) continue
    const { data: prints, error: pErr } = await db.from('service_review_prints').select('id, storage_path').eq('cycle_id', c.id)
    if (pErr) throw pErr
    const rows = (prints ?? []) as Array<{ id: string; storage_path: string }>
    if (rows.length) {
      const { error: rmErr } = await db.storage.from(BUCKET).remove(rows.map((r) => r.storage_path))
      if (rmErr) throw rmErr
      const { error: delErr } = await db.from('service_review_prints').delete().eq('cycle_id', c.id)
      if (delErr) throw delErr
    }
    const { error: markErr } = await db.from('service_review_cycles').update({ prints_deleted_at: new Date().toISOString() }).eq('id', c.id)
    if (markErr) throw markErr
    const { error: histErr } = await db.from('service_review_history').insert({ cycle_id: c.id, event: 'prints_apagados', details: { quantidade: rows.length } })
    if (histErr) throw histErr
    purgedCycles++
    purgedPrints += rows.length
  }
  return { advanced, purgedCycles, purgedPrints }
}
