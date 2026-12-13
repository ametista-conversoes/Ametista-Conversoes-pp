// Nicho do cliente (campo `clients.segment`) e o vocabulário que o app usa
// para falar do negócio dele. Mesmo arquivo no front e no servidor (a
// C.A.S.S.I.E. usa o vocabulário nos prompts).
//
// Para incluir um nicho novo no futuro: acrescente uma entrada em NICHES
// (código, nome e vocabulário). Não precisa de migration — o banco aceita
// qualquer código (migration-122).

export interface NicheVocab {
  /** "clínica", "loja", "empresa"… (minúsculo, singular) */
  business: string
  /** artigo do negócio: "a" / "o" */
  article: 'a' | 'o'
  /** quem compra: "pacientes", "clientes", "alunos"… */
  customers: string
  /** Área regulada por conselho profissional (saúde): cuidado extra com
   * promessa de resultado, preço e diagnóstico nas respostas da IA. */
  regulated: boolean
}

export interface Niche {
  code: string
  label: string
  vocab: NicheVocab
}

const HEALTH: NicheVocab = { business: 'clínica', article: 'a', customers: 'pacientes', regulated: true }
const GENERIC: NicheVocab = { business: 'empresa', article: 'a', customers: 'clientes', regulated: false }

export const NICHES: Niche[] = [
  { code: 'odontologia', label: 'Odontologia', vocab: HEALTH },
  { code: 'medico', label: 'Médico', vocab: HEALTH },
  { code: 'estetica', label: 'Estética', vocab: { ...HEALTH, regulated: false } },
  { code: 'fisioterapia', label: 'Fisioterapia', vocab: HEALTH },
  { code: 'nutricao', label: 'Nutrição', vocab: HEALTH },
  { code: 'outro', label: 'Outro', vocab: GENERIC },
]

export const DEFAULT_VOCAB = GENERIC

export const nicheOf = (code: string | null | undefined): Niche | null => NICHES.find((n) => n.code === code) ?? null
export const nicheLabel = (code: string | null | undefined) => nicheOf(code)?.label ?? 'Não definido'
export const vocabOf = (code: string | null | undefined): NicheVocab => nicheOf(code)?.vocab ?? DEFAULT_VOCAB

/** "a clínica" / "o escritório" */
export const theBusiness = (v: NicheVocab) => `${v.article} ${v.business}`
/** "da clínica" / "do escritório" */
export const ofTheBusiness = (v: NicheVocab) => `${v.article === 'a' ? 'da' : 'do'} ${v.business}`
/** Primeira letra maiúscula. */
export const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** Linha para o contexto da C.A.S.S.I.E. (todos os modos). */
export function nicheContextLine(code: string | null | undefined): string {
  const n = nicheOf(code)
  const v = vocabOf(code)
  return `Nicho do cliente: ${n ? n.label : 'não definido'}. Chame o negócio de "${v.business}" e quem compra de "${v.customers}".${v.regulated ? ' Área de saúde regulada por conselho: nada de promessa de resultado nem de diagnóstico.' : ''}`
}
