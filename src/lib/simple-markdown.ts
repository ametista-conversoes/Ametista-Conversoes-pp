// Markdown mínimo das respostas da C.A.S.S.I.E. (títulos, listas, tabelas,
// negrito, itálico, código). Só faz o parse em estruturas de dados — quem
// desenha é `MarkdownText.tsx`, com elementos React (nunca HTML cru), então
// texto vindo da IA não injeta nada na página.

export type Inline =
  | { type: 'text'; text: string }
  | { type: 'bold'; children: Inline[] }
  | { type: 'italic'; children: Inline[] }
  | { type: 'code'; text: string }
  | { type: 'break' }

export type Block =
  | { type: 'heading'; level: 1 | 2 | 3; content: Inline[] }
  | { type: 'paragraph'; lines: Inline[][] }
  | { type: 'list'; ordered: boolean; start: number; items: Inline[][] }
  | { type: 'table'; header: Inline[][]; rows: Inline[][][] }

const INLINE_RE = /(\*\*([^*]+?)\*\*|__([^_]+?)__|`([^`]+)`|\*([^*\s][^*]*?)\*|(?<![\w])_([^_\s][^_]*?)_(?![\w]))/

export function parseInline(text: string): Inline[] {
  const out: Inline[] = []
  let rest = text
  while (rest.length > 0) {
    const m = INLINE_RE.exec(rest)
    if (!m) {
      out.push({ type: 'text', text: rest })
      break
    }
    if (m.index > 0) out.push({ type: 'text', text: rest.slice(0, m.index) })
    if (m[2] != null || m[3] != null) out.push({ type: 'bold', children: parseInline(m[2] ?? m[3]) })
    else if (m[4] != null) out.push({ type: 'code', text: m[4] })
    else out.push({ type: 'italic', children: parseInline(m[5] ?? m[6]) })
    rest = rest.slice(m.index + m[0].length)
  }
  return out
}

const HEADING_RE = /^(#{1,6})\s+(.*)$/
const BULLET_RE = /^\s*[-*•]\s+(.*)$/
const ORDERED_RE = /^\s*(\d+)[.)]\s+(.*)$/
const TABLE_SEP_RE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/

const isTableRow = (line: string) => line.trim().startsWith('|') && line.trim().length > 1

function splitRow(line: string): Inline[][] {
  let s = line.trim()
  if (s.startsWith('|')) s = s.slice(1)
  if (s.endsWith('|')) s = s.slice(0, -1)
  return s.split('|').map((cell) => parseInline(cell.trim()))
}

export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  const blocks: Block[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (line.trim() === '') {
      i++
      continue
    }
    const heading = HEADING_RE.exec(line)
    if (heading) {
      const level = Math.min(heading[1].length, 3) as 1 | 2 | 3
      blocks.push({ type: 'heading', level, content: parseInline(heading[2].replace(/\s*#+\s*$/, '')) })
      i++
      continue
    }
    if (isTableRow(line) && i + 1 < lines.length && TABLE_SEP_RE.test(lines[i + 1])) {
      const header = splitRow(line)
      const rows: Inline[][][] = []
      i += 2
      while (i < lines.length && isTableRow(lines[i])) rows.push(splitRow(lines[i++]))
      blocks.push({ type: 'table', header, rows })
      continue
    }
    const bullet = BULLET_RE.exec(line)
    const ordered = ORDERED_RE.exec(line)
    if (bullet || ordered) {
      const isOrdered = !bullet
      const re = isOrdered ? ORDERED_RE : BULLET_RE
      const itemText = (m: RegExpExecArray) => (isOrdered ? m[2] : m[1])
      const start = isOrdered && ordered ? Number(ordered[1]) : 1
      const items: Inline[][] = []
      while (i < lines.length) {
        const m = re.exec(lines[i])
        if (m) {
          items.push(parseInline(itemText(m)))
          i++
        } else if (items.length > 0 && /^\s{2,}\S/.test(lines[i])) {
          // Continuação recuada do item anterior (ex.: "Evidência:" e "Ação
          // recomendada:" em linhas próprias) — com negrito etc. e quebra.
          items[items.length - 1].push({ type: 'break' }, ...parseInline(lines[i].trim()))
          i++
        } else if (lines[i].trim() === '') {
          // Linha em branco entre itens não quebra a lista (senão cada item
          // vira uma lista nova e todos aparecem como "1.").
          let j = i
          while (j < lines.length && lines[j].trim() === '') j++
          if (j < lines.length && (re.test(lines[j]) || /^\s{2,}\S/.test(lines[j]))) i = j
          else break
        } else break
      }
      blocks.push({ type: 'list', ordered: isOrdered, start, items })
      continue
    }
    const para: Inline[][] = []
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !HEADING_RE.test(lines[i]) &&
      !BULLET_RE.test(lines[i]) &&
      !ORDERED_RE.test(lines[i]) &&
      !(isTableRow(lines[i]) && i + 1 < lines.length && TABLE_SEP_RE.test(lines[i + 1]))
    ) {
      // Quebra "dura" do markdown (2 espaços no fim) vira só quebra de linha.
      para.push(parseInline(lines[i].replace(/\s+$/, '')))
      i++
    }
    blocks.push({ type: 'paragraph', lines: para })
  }
  return blocks
}
