// Ajudantes do gerador de dados de demonstração (datas, números com semente,
// insert em lotes). Sem acesso a banco fora de insertInChunks.
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'

/** Meses civis + semana corrente compartilhados pelos 2 geradores —
 * extraído só agora (Fase 50.D) pra não arriscar mexer no código já
 * testado de `seedClinicaSorriso`. */
export function resolveDemoMonths(todayISO: string) {
  const today = new Date(`${todayISO}T00:00:00Z`)
  const todayDay = today.getUTCDate()
  const m3 = { year: today.getUTCFullYear(), month0: today.getUTCMonth() }
  const m2d = new Date(Date.UTC(m3.year, m3.month0 - 1, 1))
  const m1d = new Date(Date.UTC(m3.year, m3.month0 - 2, 1))
  const m1 = { year: m1d.getUTCFullYear(), month0: m1d.getUTCMonth() }
  const m2 = { year: m2d.getUTCFullYear(), month0: m2d.getUTCMonth() }
  const m3Days = daysInMonth(m3.year, m3.month0)
  const elapsed = todayDay / m3Days
  function monthRange(year: number, month0: number) {
    return { start: isoDate(new Date(Date.UTC(year, month0, 1))), end: isoDate(new Date(Date.UTC(year, month0 + 1, 0))) }
  }
  return { today, m1, m2, m3, todayDay, m3Days, elapsed, r1: monthRange(m1.year, m1.month0), r2: monthRange(m2.year, m2.month0), r3: monthRange(m3.year, m3.month0) }
}

/** Gerador pseudoaleatório com semente (mulberry32) — mesma semente, mesmos
 * números; sem Math.random no dado-base. */
export function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  let a = h >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Segunda-feira da semana de uma data (AAAA-MM-DD). */
export function mondayOf(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`)
  return addDaysIso(iso, -((d.getUTCDay() + 6) % 7))
}

export function brl(n: number): string {
  return `R$ ${Math.round(n).toLocaleString('pt-BR')}`
}

/** R$ com centavos (custos por lead/venda). */
export function brl2(n: number): string {
  return `R$ ${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/** AAAA-MM-DD → dd/mm. */
export function ddmm(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
}

export function daysInMonth(year: number, month0: number): number {
  return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate()
}
export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}
export function round2(n: number): number {
  return Math.round(n * 100) / 100
}
export function randBetween(min: number, max: number): number {
  return min + Math.random() * (max - min)
}
export function randInt(min: number, max: number): number {
  return Math.floor(randBetween(min, max + 1))
}
export function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

interface DaySeed {
  date: string
  spend: number
  clicks: number
  impressions: number
  conversions: number
}

/** 1 mês de dado diário com variação natural em volta de uma meta de
 * investimento + CPL (custo por lead) — nunca linha reta. `skipFirstDays`
 * pula os primeiros N dias sem nenhum anúncio no ar (usado só no mês 1,
 * "os anúncios começam na semana 3"). `maxDay` corta o mês num dia
 * específico (usado no mês corrente, que é sempre parcial). */
export function buildDailySeries(year: number, month0: number, monthlySpend: number, cpl: number, skipFirstDays: number, maxDay?: number): DaySeed[] {
  const totalDays = maxDay ?? daysInMonth(year, month0)
  const adDays = Math.max(1, totalDays - skipFirstDays)
  const avgSpend = monthlySpend / adDays
  const out: DaySeed[] = []
  for (let day = 1; day <= totalDays; day++) {
    const date = isoDate(new Date(Date.UTC(year, month0, day)))
    if (day <= skipFirstDays) {
      out.push({ date, spend: 0, clicks: 0, impressions: 0, conversions: 0 })
      continue
    }
    const spend = round2(Math.max(0, avgSpend * randBetween(0.55, 1.55)))
    const cpc = randBetween(1.4, 2.4)
    const clicks = Math.max(1, Math.round(spend / cpc))
    const ctr = randBetween(1.6, 3.4) / 100
    const impressions = Math.max(clicks, Math.round(clicks / ctr))
    const effectiveCpl = cpl * randBetween(0.75, 1.3)
    const conversions = Math.max(0, Math.round(spend / effectiveCpl))
    out.push({ date, spend, clicks, impressions, conversions })
  }
  return out
}

export async function insertInChunks(supabase: SupabaseClient, table: string, rows: Record<string, unknown>[], chunkSize = 300) {
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize)
    if (chunk.length === 0) continue
    const { error } = await supabase.from(table).insert(chunk)
    if (error) throw new Error(`insert ${table}: ${error.message}`)
  }
}

