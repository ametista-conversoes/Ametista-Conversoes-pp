import { useState } from 'react'
import { ExternalLink, Pencil, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { CompetitorDialog } from '@/components/competitors/CompetitorDialog'
import type { CompetitorRecord } from '@/hooks/useCompetitorAnalysis'

interface CompetitorListProps {
  clientId: string
  competitors: CompetitorRecord[]
}

/** Só links http(s) — o campo é digitado à mão. */
function safeHttpUrl(value: string | null): string | null {
  if (!value) return null
  const v = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`
  try {
    const u = new URL(v)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null
  } catch {
    return null
  }
}

/** Concorrentes do cliente (3 a 5 ativos). */
export function CompetitorList({ clientId, competitors }: CompetitorListProps) {
  const [editing, setEditing] = useState<CompetitorRecord | null>(null)
  const [open, setOpen] = useState(false)
  const activeCount = competitors.filter((c) => c.active).length

  const links = (c: CompetitorRecord) =>
    [
      { label: 'Instagram', href: c.instagram && !c.instagram.startsWith('http') ? `https://instagram.com/${c.instagram.replace(/^@/, '')}` : c.instagram },
      { label: 'Facebook', href: c.facebook_url },
      { label: 'Site', href: c.site_url },
      { label: 'Google Maps', href: c.maps_url },
    ]
      .map((l) => ({ label: l.label, href: safeHttpUrl(l.href) }))
      .filter((l): l is { label: string; href: string } => !!l.href)

  return (
    <Card className="rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6">
      <CardHeader className="flex flex-row items-start justify-between gap-3 p-0">
        <div>
          <CardTitle className="text-base">Concorrentes</CardTitle>
          <CardDescription>
            {activeCount} ativo(s) de 3 a 5.{activeCount < 3 && ' Cadastre pelo menos 3 para a análise do mês.'}
          </CardDescription>
        </div>
        <Button
          size="sm"
          onClick={() => {
            setEditing(null)
            setOpen(true)
          }}
          disabled={activeCount >= 5}
        >
          <Plus className="mr-1 h-4 w-4" /> Adicionar
        </Button>
      </CardHeader>
      <CardContent className="space-y-2 p-0 pt-4">
        {competitors.length === 0 && <p className="text-sm text-muted-foreground">Nenhum concorrente cadastrado.</p>}
        {competitors.map((c) => (
          <div key={c.id} className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-[#1A2540] p-3">
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-medium text-foreground">{c.name}</span>
                {!c.active && <Badge className="border-slate-500/20 bg-slate-500/10 text-slate-400">Inativo</Badge>}
              </div>
              {c.reason && <p className="text-xs text-muted-foreground">{c.reason}</p>}
              <div className="flex flex-wrap gap-3 text-xs">
                {links(c).map((l) => (
                  <a key={l.label} href={l.href} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-purple-400 hover:underline">
                    {l.label} <ExternalLink className="h-3 w-3" />
                  </a>
                ))}
              </div>
            </div>
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Editar ${c.name}`}
              onClick={() => {
                setEditing(c)
                setOpen(true)
              }}
            >
              <Pencil className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </CardContent>
      {open && <CompetitorDialog key={editing?.id ?? 'new'} clientId={clientId} competitor={editing} open={open} onOpenChange={setOpen} />}
    </Card>
  )
}
