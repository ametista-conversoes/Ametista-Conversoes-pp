import { describe, expect, it } from 'vitest'
import { NICHES, nicheContextLine, nicheLabel, ofTheBusiness, theBusiness, vocabOf } from '../../supabase/functions/_shared/niche.ts'

describe('nicho do cliente', () => {
  it('vocabulário por nicho, com padrão genérico', () => {
    expect(theBusiness(vocabOf('odontologia'))).toBe('a clínica')
    expect(vocabOf('odontologia').customers).toBe('pacientes')
    expect(theBusiness(vocabOf(null))).toBe('a empresa')
    expect(ofTheBusiness(vocabOf('desconhecido'))).toBe('da empresa')
    expect(nicheLabel(null)).toBe('Não definido')
  })

  it('códigos válidos para o banco (minúsculas, números e _)', () => {
    for (const n of NICHES) expect(n.code).toMatch(/^[a-z0-9_]{2,40}$/)
    expect(new Set(NICHES.map((n) => n.code)).size).toBe(NICHES.length)
  })

  it('linha para a C.A.S.S.I.E.', () => {
    expect(nicheContextLine('odontologia')).toContain('Chame o negócio de "clínica" e quem compra de "pacientes"')
    expect(nicheContextLine('outro')).not.toContain('saúde')
  })
})
