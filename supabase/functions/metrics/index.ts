// Ametista Conversões — tarefas agendadas de métricas (módulo único).
//
// Rotas (todas exigem o cabeçalho X-Cron-Secret = segredo CRON_SECRET, o
// mesmo da função integrations; chamadas pelo pg_cron, nunca pelo navegador):
//   POST .../metrics/refresh   {}  — de hora em hora: valor atual das metas
//                                    automáticas + cache do Health Score
//   POST .../metrics/daily     {}  — 1x por dia, depois do snapshot executivo:
//                                    MRR e budget gerenciado do dia; ciclos da
//                                    Revisão de atendimento (medição e prints
//                                    apagados 90 dias após encerrar)
//
// Publicar com --no-verify-jwt (não há usuário logado: só o segredo).
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { timingSafeEqual } from 'node:crypto'
import { captureExecutiveMoney, checkMetricAlerts, refreshClientCaches } from '../_shared/metrics-jobs.ts'
import { runServiceReviewJobs } from '../_shared/service-review-jobs.ts'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function safeCompare(a: string, b: string): boolean {
  const ab = new TextEncoder().encode(a)
  const bb = new TextEncoder().encode(b)
  return ab.length === bb.length && timingSafeEqual(ab, bb)
}

async function logServerError(context: string, error: unknown) {
  try {
    await getServiceClient()
      .from('error_logs')
      .insert({
        source: 'edge_function',
        function_name: 'metrics',
        message: `${context}: ${error instanceof Error ? error.message : JSON.stringify(error)}`,
        stack: error instanceof Error ? (error.stack ?? null) : null,
      })
  } catch (err) {
    console.error('logServerError falhou', err)
  }
}

function getServiceClient() {
  return createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return jsonResponse({ error: 'Método não suportado' }, 405)
  const expected = Deno.env.get('CRON_SECRET') ?? ''
  if (!expected || !safeCompare(req.headers.get('X-Cron-Secret') ?? '', expected)) {
    return jsonResponse({ error: 'Não autorizado' }, 401)
  }
  const url = new URL(req.url)
  const db = getServiceClient()
  try {
    if (url.pathname.endsWith('/refresh')) {
      const caches = await refreshClientCaches(db)
      const alerts = await checkMetricAlerts(db)
      return jsonResponse({ ok: true, ...caches, alerts: alerts.created })
    }
    if (url.pathname.endsWith('/daily')) {
      const money = await captureExecutiveMoney(db)
      const serviceReview = await runServiceReviewJobs(db)
      return jsonResponse({ ok: true, ...money, serviceReview })
    }
    return jsonResponse({ error: 'Rota não encontrada' }, 404)
  } catch (error) {
    await logServerError(url.pathname, error)
    return jsonResponse({ error: 'Falha ao recalcular métricas' }, 500)
  }
})
