import { useEffect, useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useSaveEntry } from '@/hooks/useCompetitorAnalysis'
import { AD_FORMAT_LABEL, type AdFormat } from '../../../supabase/functions/_shared/client-ads.ts'
import {
  AD_DESTINATION_LABEL,
  FIELD_GROUPS,
  type AdDestination,
  type EntryValues,
} from '../../../supabase/functions/_shared/competitor-compare.ts'

const FORMAT_OPTIONS: AdFormat[] = ['video', 'carrossel', 'imagem', 'pesquisa', 'performance_max']

const KEY_LABEL: Partial<Record<keyof EntryValues, string>> = {
  google_advertises: 'Anuncia?',
  google_ads_count: 'Quantos',
  maps_rating: 'Nota (0–5)',
  maps_reviews: 'Avaliações',
  instagram_followers: 'Seguidores',
  instagram_posts_month: 'Posts no mês',
  auction_overlap_rate: 'Sobreposição (%)',
  auction_impression_share: 'Parcela de impressões (%)',
}

const DECIMAL_KEYS = new Set<keyof EntryValues>(['maps_rating', 'whatsapp_response_minutes', 'auction_overlap_rate', 'auction_impression_share'])

interface EntryFormProps {
  analysisId: string
  competitorId: string | null
  /** Valores salvos (manual). */
  initial: EntryValues
  /** Só na linha do cliente: valores automáticos (não editáveis). */
  auto?: Partial<EntryValues>
  autoNotes?: Partial<Record<keyof EntryValues, string>>
  offerSuggestion?: string | null
  readOnly: boolean
}

/** Os 13 campos de uma linha do mês (concorrente ou cliente). */
export function EntryForm({ analysisId, competitorId, initial, auto = {}, autoNotes = {}, offerSuggestion, readOnly }: EntryFormProps) {
  const save = useSaveEntry()
  const [values, setValues] = useState<EntryValues>(initial)
  const [dirty, setDirty] = useState(false)
  const [savedAt, setSavedAt] = useState<Date | null>(null)
  const version = useRef(0)
  const isClient = competitorId == null
  const set = <K extends keyof EntryValues>(k: K, v: EntryValues[K]) => {
    setValues((s) => ({ ...s, [k]: v }))
    version.current++
    setDirty(true)
  }

  // Salva sozinho 1 s depois da última mudança (antes, quem saía da tela sem
  // clicar "Salvar" perdia o que tinha digitado).
  useEffect(() => {
    if (!dirty || readOnly) return
    const v = version.current
    const t = setTimeout(async () => {
      try {
        await save.mutateAsync({ analysisId, competitorId, values })
        if (version.current === v) {
          setDirty(false)
          setSavedAt(new Date())
        }
      } catch {
        // erro já avisado pelo hook; continua "não salvo"
      }
    }, 1000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, dirty])

  // Aviso do navegador se tentar sair com algo ainda não salvo.
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const isAuto = (k: keyof EntryValues) => isClient && k in auto
  const shown = <K extends keyof EntryValues>(k: K): EntryValues[K] => (isAuto(k) ? (auto[k] as EntryValues[K]) : values[k])

  function input(k: keyof EntryValues, groupLabel: string) {
    const ariaLabel = KEY_LABEL[k] ? `${groupLabel}: ${KEY_LABEL[k]}` : groupLabel
    const disabled = readOnly || isAuto(k)
    if (k === 'google_advertises' || k === 'responds_reviews') {
      const v = shown(k) as boolean | null
      return (
        <Select value={v == null ? '' : v ? 'sim' : 'nao'} disabled={disabled} onValueChange={(x) => set(k, x === 'sim')}>
          <SelectTrigger className="h-8 w-28" aria-label={ariaLabel}>
            <SelectValue placeholder="—" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="sim">Sim</SelectItem>
            <SelectItem value="nao">Não</SelectItem>
          </SelectContent>
        </Select>
      )
    }
    if (k === 'formats') {
      const current = shown('formats')
      return (
        <div className="flex flex-wrap gap-3">
          {FORMAT_OPTIONS.map((f) => (
            <label key={f} className="flex items-center gap-1.5 text-xs">
              <Checkbox
                checked={current.includes(f)}
                disabled={disabled}
                onCheckedChange={(c) => set('formats', c === true ? [...current, f] : current.filter((x) => x !== f))}
              />
              {AD_FORMAT_LABEL[f]}
            </label>
          ))}
        </div>
      )
    }
    if (k === 'ad_destination') {
      return (
        <Select value={values.ad_destination ?? ''} disabled={disabled} onValueChange={(x) => set('ad_destination', x as AdDestination)}>
          <SelectTrigger className="h-8 w-36" aria-label="Destino do anúncio">
            <SelectValue placeholder="—" />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(AD_DESTINATION_LABEL) as AdDestination[]).map((d) => (
              <SelectItem key={d} value={d}>
                {AD_DESTINATION_LABEL[d]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )
    }
    if (k === 'main_offer') {
      return (
        <div className="flex w-full flex-wrap items-center gap-2">
          <Input className="h-8 min-w-0 flex-1" value={values.main_offer ?? ''} disabled={disabled} maxLength={200} onChange={(e) => set('main_offer', e.target.value || null)} aria-label="Oferta / chamada principal" />
          {isClient && offerSuggestion && !readOnly && !values.main_offer && (
            <Button type="button" size="sm" variant="outline" onClick={() => set('main_offer', offerSuggestion)}>
              Usar o criativo aprovado
            </Button>
          )}
        </div>
      )
    }
    const v = shown(k) as number | null
    return (
      <Input
        type="number"
        min="0"
        step={DECIMAL_KEYS.has(k) ? '0.1' : '1'}
        className="h-8 w-28"
        value={v ?? ''}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(e) => set(k, (e.target.value === '' ? null : Number(e.target.value)) as never)}
      />
    )
  }

  return (
    <div className="space-y-3">
      {FIELD_GROUPS.map((g) => (
        <div key={g.n} className="grid gap-1.5 border-b border-[#1A2540] pb-3 last:border-0 sm:grid-cols-[minmax(0,16rem)_1fr]">
          <div className="text-sm">
            <span className="text-foreground">
              {g.n}. {g.label}
            </span>
            {!isClient && <p className="text-xs text-muted-foreground">Onde olhar: {g.source}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {g.keys.map((k) => (
              <div key={k} className="flex flex-wrap items-center gap-2">
                {g.keys.length > 1 && <span className="text-xs text-muted-foreground">{KEY_LABEL[k]}</span>}
                {input(k, g.label)}
                {isAuto(k) && <Badge className="border-purple-600/20 bg-purple-600/15 text-purple-400">automático</Badge>}
                {isAuto(k) && autoNotes[k] && <span className="text-xs text-muted-foreground">{autoNotes[k]}</span>}
              </div>
            ))}
          </div>
        </div>
      ))}
      {!readOnly && (
        <div className="flex items-center justify-end gap-3">
          <span className="text-xs text-muted-foreground" aria-live="polite" data-testid="entry-save-status">
            {save.isPending ? 'Salvando...' : dirty ? 'Alterações ainda não salvas' : savedAt ? `Salvo automaticamente às ${savedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}
          </span>
          <Button
            size="sm"
            disabled={!dirty || save.isPending}
            onClick={async () => {
              const v = version.current
              await save.mutateAsync({ analysisId, competitorId, values })
              if (version.current === v) {
                setDirty(false)
                setSavedAt(new Date())
              }
            }}
          >
            Salvar agora
          </Button>
        </div>
      )}
    </div>
  )
}
