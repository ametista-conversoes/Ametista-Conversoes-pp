// Ametista Conversões — Fase 64: funções puras da C.A.S.S.I.E. (sem
// Deno/Supabase) — a Edge Function usa e o Vitest testa
// (src/lib/cassie-usage.test.ts).

export interface ModelConfig {
  model: string
  reasoning_effort: string | null
  input_price_usd: number
  cached_input_price_usd: number
  output_price_usd: number
}

export interface OpenAIUsage {
  input_tokens?: number
  input_tokens_details?: { cached_tokens?: number }
  output_tokens?: number
  output_tokens_details?: { reasoning_tokens?: number }
}

export interface UsageNumbers {
  inputTokens: number | null
  cachedInputTokens: number | null
  outputTokens: number | null
  reasoningTokens: number | null
  costUsd: number | null
}

/** Tokens e custo estimado (US$) de uma chamada, pelos preços da config.
 * Tokens em cache cobram o preço de cache; raciocínio já vem dentro da
 * saída (cobrado como saída). Sem `usage` na resposta → tudo nulo. */
export function usageCost(usage: OpenAIUsage | undefined, config: ModelConfig): UsageNumbers {
  if (!usage || usage.input_tokens == null || usage.output_tokens == null) {
    return { inputTokens: null, cachedInputTokens: null, outputTokens: null, reasoningTokens: null, costUsd: null }
  }
  const cached = usage.input_tokens_details?.cached_tokens ?? 0
  const fresh = Math.max(0, usage.input_tokens - cached)
  const cost =
    (fresh * Number(config.input_price_usd) +
      cached * Number(config.cached_input_price_usd) +
      usage.output_tokens * Number(config.output_price_usd)) /
    1_000_000
  return {
    inputTokens: usage.input_tokens,
    cachedInputTokens: cached,
    outputTokens: usage.output_tokens,
    reasoningTokens: usage.output_tokens_details?.reasoning_tokens ?? null,
    costUsd: Math.round(cost * 1_000_000) / 1_000_000,
  }
}

// ---- Adendo do contrato: nada de nome, telefone ou e-mail de lead pra IA, e
// nenhum dado de saúde. Pergunta com esses temas sai inteira; nas demais,
// e-mail e telefone escritos no meio do texto viram "[removido]".

const PERSONAL_QUESTION =
  /\b(nome|name|sobrenome|telefone|fone|phone|celular|whats\s*app|whatsapp|zap|e-?mail|cpf|rg|endere[cç]o|cep|data de nascimento|nascimento)\b/i
const HEALTH_QUESTION =
  /\b(sa[uú]de|doen[cç]a|medica[cç][aã]o|medicamento|rem[eé]dio|alergi|diagn[oó]stic|sintoma|hist[oó]rico m[eé]dico|cirurgia|gr[aá]vida|gestante|gravidez|press[aã]o alta|diabet|hipertens|condi[cç][aã]o m[eé]dica)/i
const EMAIL_IN_TEXT = /[^\s@]+@[^\s@]+\.[^\s@]+/g
const PHONE_IN_TEXT = /(?:\+?55\s*)?(?:\(?\d{2}\)?\s*)?9?\d{4}[-\s.]?\d{4}\b/g

export function isSensitiveQuestion(title: string): boolean {
  return PERSONAL_QUESTION.test(title) || HEALTH_QUESTION.test(title)
}

export function redactContactInfo(text: string): string {
  return text.replace(EMAIL_IN_TEXT, '[removido]').replace(PHONE_IN_TEXT, '[removido]')
}

/** Respostas abertas prontas pra ir à IA: sem perguntas pessoais/de saúde e
 * sem e-mail/telefone no meio do texto. */
export function sanitizeOpenAnswers<T extends { title: string; answerText: string }>(rows: T[]): T[] {
  return rows
    .filter((row) => !isSensitiveQuestion(row.title))
    .map((row) => ({ ...row, answerText: redactContactInfo(row.answerText) }))
    .filter((row) => row.answerText.replace(/\[removido\]/g, '').trim().length > 0)
}
