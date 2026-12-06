import { Fragment } from 'react'
import { parseMarkdown, type Inline } from '@/lib/simple-markdown'

function renderInline(nodes: Inline[]): React.ReactNode {
  return nodes.map((node, i) => {
    switch (node.type) {
      case 'text':
        return <Fragment key={i}>{node.text}</Fragment>
      case 'bold':
        return (
          <strong key={i} className="font-semibold text-foreground">
            {renderInline(node.children)}
          </strong>
        )
      case 'italic':
        return <em key={i}>{renderInline(node.children)}</em>
      case 'break':
        return <br key={i} />
      case 'code':
        return (
          <code key={i} className="rounded bg-background/60 px-1 py-0.5 text-xs">
            {node.text}
          </code>
        )
    }
  })
}

const HEADING_CLASS = { 1: 'text-base font-semibold', 2: 'text-sm font-semibold', 3: 'text-sm font-semibold text-purple-300' }

/** Resposta da C.A.S.S.I.E. em markdown, desenhada com elementos React. */
export function MarkdownText({ content }: { content: string }) {
  const blocks = parseMarkdown(content)
  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {blocks.map((block, i) => {
        switch (block.type) {
          case 'heading':
            return (
              <p key={i} role="heading" aria-level={block.level} className={`${HEADING_CLASS[block.level]} pt-1 text-foreground`}>
                {renderInline(block.content)}
              </p>
            )
          case 'paragraph':
            return (
              <p key={i}>
                {block.lines.map((line, j) => (
                  <Fragment key={j}>
                    {j > 0 && <br />}
                    {renderInline(line)}
                  </Fragment>
                ))}
              </p>
            )
          case 'list': {
            const List = block.ordered ? 'ol' : 'ul'
            return (
              <List key={i} start={block.ordered && block.start !== 1 ? block.start : undefined} className={`space-y-1 pl-5 ${block.ordered ? 'list-decimal' : 'list-disc'} marker:text-purple-400`}>
                {block.items.map((item, j) => (
                  <li key={j}>{renderInline(item)}</li>
                ))}
              </List>
            )
          }
          case 'table':
            return (
              <div key={i} className="overflow-x-auto rounded-lg border border-[#1A2540]">
                <table className="w-full border-collapse text-xs">
                  <thead className="bg-background/40">
                    <tr>
                      {block.header.map((cell, j) => (
                        <th key={j} className="border-b border-[#1A2540] px-2 py-1.5 text-left font-semibold text-foreground">
                          {renderInline(cell)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, r) => (
                      <tr key={r} className="border-b border-[#1A2540] last:border-0">
                        {row.map((cell, j) => (
                          <td key={j} className="px-2 py-1.5 align-top">
                            {renderInline(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
        }
      })}
    </div>
  )
}
