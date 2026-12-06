import { describe, expect, it } from 'vitest'
import { parseInline, parseMarkdown } from './simple-markdown'

describe('parseInline', () => {
  it('negrito, itálico e código', () => {
    expect(parseInline('CPA **R$ 43,10** é *bom* e `ok`')).toEqual([
      { type: 'text', text: 'CPA ' },
      { type: 'bold', children: [{ type: 'text', text: 'R$ 43,10' }] },
      { type: 'text', text: ' é ' },
      { type: 'italic', children: [{ type: 'text', text: 'bom' }] },
      { type: 'text', text: ' e ' },
      { type: 'code', text: 'ok' },
    ])
  })

  it('não confunde multiplicação nem asterisco solto com itálico', () => {
    expect(parseInline('valor × 2 * 3')).toEqual([{ type: 'text', text: 'valor × 2 * 3' }])
    expect(parseInline('nome_de_coluna')).toEqual([{ type: 'text', text: 'nome_de_coluna' }])
  })
})

describe('parseMarkdown', () => {
  it('tabela com cabeçalho e linhas', () => {
    const [table] = parseMarkdown('| Métrica | Valor |\n|---|---|\n| CPA | **R$ 43,10** |\n| ROAS | 4,87x |')
    expect(table.type).toBe('table')
    if (table.type !== 'table') return
    expect(table.header).toHaveLength(2)
    expect(table.rows).toHaveLength(2)
    expect(table.rows[0][1]).toEqual([{ type: 'bold', children: [{ type: 'text', text: 'R$ 43,10' }] }])
  })

  it('títulos, listas e parágrafos com quebra de linha', () => {
    const blocks = parseMarkdown('## Gargalo\nClique → lead  \nsegunda linha\n\n1. Revisar página\n2. Testar oferta\n- item a\n- item b')
    expect(blocks.map((b) => b.type)).toEqual(['heading', 'paragraph', 'list', 'list'])
    if (blocks[1].type === 'paragraph') expect(blocks[1].lines).toHaveLength(2)
    if (blocks[2].type === 'list') expect(blocks[2].ordered).toBe(true)
    if (blocks[3].type === 'list') expect(blocks[3].items).toHaveLength(2)
  })

  it('lista numerada com linha em branco entre itens e continuação com negrito (riscos da Auditora)', () => {
    const md = [
      '1. **Gravidade: média — Tarefas atrasadas**',
      '   **Evidência:** 1 tarefa atrasada.',
      '   **Ação recomendada:** cobrar novo prazo.',
      '',
      '2. **Gravidade: média — Teste A/B sem decisão**',
      '   **Evidência:** 66 dias.',
      '',
      'Fim.',
    ].join('\n')
    const blocks = parseMarkdown(md)
    expect(blocks.map((b) => b.type)).toEqual(['list', 'paragraph'])
    const list = blocks[0]
    if (list.type !== 'list') throw new Error('esperava lista')
    expect(list.items).toHaveLength(2)
    expect(list.start).toBe(1)
    const item = list.items[0]
    expect(item.filter((n) => n.type === 'bold')).toHaveLength(3)
    expect(item.filter((n) => n.type === 'break')).toHaveLength(2)
    expect(JSON.stringify(item)).not.toContain('**')
  })

  it('lista numerada que começa em 3 mantém o número', () => {
    const list = parseMarkdown('3. terceiro\n4. quarto')[0]
    if (list.type !== 'list') throw new Error('esperava lista')
    expect(list.start).toBe(3)
  })

  it('linha com | mas sem separador continua parágrafo', () => {
    expect(parseMarkdown('A | B')[0].type).toBe('paragraph')
  })
})
