import { describe, expect, it } from 'vitest'
import { isSensitiveQuestion, redactContactInfo, sanitizeOpenAnswers, usageCost } from '../../supabase/functions/cassie/openai-usage.ts'

const config = { model: 'x', reasoning_effort: 'low', input_price_usd: 1, cached_input_price_usd: 0.05, output_price_usd: 5 }

describe('usageCost', () => {
  it('cobra entrada nova, cache e saída (raciocínio já dentro da saída)', () => {
    const result = usageCost(
      { input_tokens: 2000, input_tokens_details: { cached_tokens: 1000 }, output_tokens: 600, output_tokens_details: { reasoning_tokens: 400 } },
      config,
    )
    // 1000 × 1 + 1000 × 0,05 + 600 × 5 = 4050 → /1M
    expect(result).toEqual({ inputTokens: 2000, cachedInputTokens: 1000, outputTokens: 600, reasoningTokens: 400, costUsd: 0.00405 })
  })

  it('sem usage na resposta, tudo nulo', () => {
    expect(usageCost(undefined, config).costUsd).toBeNull()
  })
})

describe('filtro do Adendo (respostas de formulário pra IA)', () => {
  it('pergunta de nome, contato ou saúde sai', () => {
    for (const title of ['Nome completo', 'Seu WhatsApp', 'E-mail', 'Telefone para contato', 'Tem alguma alergia?', 'Usa algum medicamento?', 'Histórico médico']) {
      expect(isSensitiveQuestion(title), title).toBe(true)
    }
    for (const title of ['Qual tratamento você procura?', 'O que te impede de começar?', 'Como conheceu a clínica?']) {
      expect(isSensitiveQuestion(title), title).toBe(false)
    }
  })

  it('e-mail e telefone no meio do texto viram [removido]', () => {
    expect(redactContactInfo('me chama no (92) 99460-7030 ou ana@x.com')).toBe('me chama no [removido] ou [removido]')
    expect(redactContactInfo('quero clarear 2 dentes')).toBe('quero clarear 2 dentes')
  })

  it('sanitizeOpenAnswers tira as sensíveis e as que ficam vazias', () => {
    const rows = [
      { title: 'Nome', answerText: 'Ana' },
      { title: 'O que te incomoda no sorriso?', answerText: 'manchas, liga 11988887777' },
      { title: 'Algo mais?', answerText: '11988887777' },
    ]
    expect(sanitizeOpenAnswers(rows)).toEqual([{ title: 'O que te incomoda no sorriso?', answerText: 'manchas, liga [removido]' }])
  })
})
