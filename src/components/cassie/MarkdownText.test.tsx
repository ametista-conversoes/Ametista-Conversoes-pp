import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MarkdownText } from './MarkdownText'

describe('MarkdownText', () => {
  it('desenha negrito, título e tabela sem deixar ** e | crus', () => {
    const { container } = render(
      <MarkdownText content={'## Resumo\nCPA **R$ 43,10** — **BOM**\n\n| Métrica | Valor |\n|---|---|\n| ROAS | 4,87x |'} />,
    )
    expect(screen.getByRole('heading', { name: 'Resumo' })).toBeInTheDocument()
    expect(screen.getByText('R$ 43,10').tagName).toBe('STRONG')
    expect(screen.getByRole('table')).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: '4,87x' })).toBeInTheDocument()
    expect(container.textContent).not.toContain('**')
    expect(container.textContent).not.toContain('|')
  })

  it('não interpreta HTML vindo da resposta', () => {
    const { container } = render(<MarkdownText content={'<img src=x onerror=alert(1)> **ok**'} />)
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>')
  })
})
