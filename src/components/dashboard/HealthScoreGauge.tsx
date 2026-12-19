import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'

interface SubScore {
  label: string
  value: number | null
}

interface HealthScoreGaugeProps {
  score: number | null
  subScores: SubScore[]
  /** Riscos altos abertos que tiraram pontos (−15 no pilar). */
  risks?: Array<{ title: string; pillar: string }>
  /** Ficha do cliente (Portal do Gestor): abre já com o detalhamento. */
  defaultExpanded?: boolean
}

/** Pilar abaixo da faixa verde (< 75) = ponto que não está bom. */
const WEAK_PILLAR_BELOW = 75

const PILLAR_LABEL: Record<string, string> = { desempenho: 'Desempenho', financeiro: 'Financeiro', entrega: 'Entrega' }

function scoreColor(score: number) {
  if (score >= 75) return '#199E70'
  if (score >= 50) return '#eda100'
  return '#e34948'
}

export function HealthScoreGauge({ score, subScores, risks = [], defaultExpanded = false }: HealthScoreGaugeProps) {
  const [expanded, setExpanded] = useState(defaultExpanded)
  const weak = subScores.filter((s) => s.value !== null && s.value < WEAK_PILLAR_BELOW)
  const safeScore = score ?? 0
  const radius = 42
  const circumference = 2 * Math.PI * radius
  const offset = circumference * (1 - safeScore / 100)
  const color = scoreColor(safeScore)

  return (
    <Card className="rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-4 text-left"
        aria-expanded={expanded}
      >
        <div className="flex items-center gap-4">
          <div className="relative h-24 w-24 shrink-0">
            <svg width="96" height="96" viewBox="0 0 96 96" className="-rotate-90">
              <circle cx="48" cy="48" r={radius} fill="none" stroke="#1A2540" strokeWidth="8" />
              {score !== null && (
                <circle
                  cx="48"
                  cy="48"
                  r={radius}
                  fill="none"
                  stroke={color}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={offset}
                />
              )}
            </svg>
            <div className="absolute inset-0 flex items-center justify-center text-xl font-semibold text-foreground">
              {score ?? '—'}
            </div>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Health Score</p>
            <p className="text-xs text-muted-foreground/70">Clique para ver o detalhamento</p>
          </div>
        </div>
        <ChevronDown className={cn('h-5 w-5 shrink-0 text-muted-foreground transition-transform', expanded && 'rotate-180')} />
      </button>

      {expanded && (
        <div className="mt-5 space-y-4 border-t border-[#1A2540] pt-4">
          {score !== null && (
            <p className="text-sm" data-testid="health-weak-pillars">
              {weak.length === 0 ? (
                <span className="text-emerald-400">Todos os pilares estão bons.</span>
              ) : (
                <span className="text-muted-foreground">
                  Não está bom:{' '}
                  <span className="font-medium text-foreground">
                    {weak.map((s) => `${s.label} (${s.value})`).join(', ')}
                  </span>
                </span>
              )}
            </p>
          )}
          {subScores.map((s) => (
            <div key={s.label}>
              <div className="mb-1 flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{s.label}</span>
                <span className="font-medium" style={s.value !== null ? { color: scoreColor(s.value) } : undefined}>
                  {s.value ?? '—'}
                </span>
              </div>
              <Progress value={s.value ?? 0} />
            </div>
          ))}
          {risks.length > 0 && (
            <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-3 text-sm" data-testid="health-risks">
              <p className="font-medium text-amber-400">Riscos altos em aberto</p>
              <ul className="mt-1 space-y-0.5 text-muted-foreground">
                {risks.map((r, i) => (
                  <li key={i}>
                    {r.title} <span className="text-amber-400/80">(−15 em {PILLAR_LABEL[r.pillar] ?? r.pillar})</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Card>
  )
}
