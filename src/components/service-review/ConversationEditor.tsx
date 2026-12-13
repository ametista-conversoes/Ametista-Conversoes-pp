import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ImagePlus, ShieldAlert, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  useDeleteReviewPrint,
  useSaveConversation,
  useUploadReviewPrint,
  type ConversationRecord,
  type ReviewPrint,
} from '@/hooks/useServiceReview'
import { theBusiness, vocabOf } from '../../../supabase/functions/_shared/niche.ts'
import { FINAL_LABEL_TEXT, FINAL_LABELS, LOSS_POINT_LABEL, LOSS_POINTS, type FinalLabel, type LossPoint } from '../../../supabase/functions/_shared/service-review.ts'

interface ConversationEditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  clientId: string
  cycleId: string
  conversations: ConversationRecord[]
  prints: ReviewPrint[]
  /** Conversa aberta; null = nova. */
  startId: string | null
  readOnly: boolean
  /** Nicho do cliente (vocabulário: "a clínica", "a loja"…). */
  segment?: string | null
}

type Form = {
  final_label: FinalLabel | null
  first_response_minutes: string
  loss_point: LossPoint | null
  loss_point_other: string
  lead_question: string
  clinic_answer: string
  notes: string
}

const toForm = (c: ConversationRecord | null): Form => ({
  final_label: c?.final_label ?? null,
  first_response_minutes: c?.first_response_minutes != null ? String(c.first_response_minutes) : '',
  loss_point: c?.loss_point ?? null,
  loss_point_other: c?.loss_point_other ?? '',
  lead_question: c?.lead_question ?? '',
  clinic_answer: c?.clinic_answer ?? '',
  notes: c?.notes ?? '',
})

/** Cadastro rápido: print grande à esquerda, formulário à direita e "Salvar e
 * próxima" sem fechar a tela. */
export function ConversationEditor({ open, onOpenChange, clientId, cycleId, conversations, prints, startId, readOnly, segment }: ConversationEditorProps) {
  const business = theBusiness(vocabOf(segment))
  const save = useSaveConversation()
  const upload = useUploadReviewPrint()
  const removePrint = useDeleteReviewPrint()
  const fileRef = useRef<HTMLInputElement>(null)
  const [currentId, setCurrentId] = useState<string | null>(startId)
  const current = conversations.find((c) => c.id === currentId) ?? null
  const [form, setForm] = useState<Form>(() => toForm(current))
  const [printIndex, setPrintIndex] = useState(0)
  const index = current ? conversations.findIndex((c) => c.id === current.id) : conversations.length
  const myPrints = current ? prints.filter((p) => p.conversation_id === current.id) : []
  const shownPrint = myPrints[Math.min(printIndex, Math.max(0, myPrints.length - 1))]
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }))

  const go = (c: ConversationRecord | null) => {
    setCurrentId(c?.id ?? null)
    setForm(toForm(c))
    setPrintIndex(0)
  }

  async function persist(): Promise<string> {
    return save.mutateAsync({
      id: current?.id,
      cycle_id: cycleId,
      final_label: form.final_label,
      first_response_minutes: form.first_response_minutes.trim() === '' ? null : Number(form.first_response_minutes),
      loss_point: form.loss_point,
      loss_point_other: form.loss_point === 'outro' ? form.loss_point_other.trim() || null : null,
      lead_question: form.lead_question.trim() || null,
      clinic_answer: form.clinic_answer.trim() || null,
      notes: form.notes.trim() || null,
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[95vh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>
            Conversa {index + 1}
            {!current && ' (nova)'} de {conversations.length + (current ? 0 : 1)}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-5 md:grid-cols-[1.1fr_1fr]">
          <div className="space-y-3">
            <div className="flex min-h-[320px] items-center justify-center rounded-lg border border-[#1A2540] bg-background/40">
              {shownPrint?.signedUrl ? (
                <a href={shownPrint.signedUrl} target="_blank" rel="noreferrer noopener" className="block">
                  <img src={shownPrint.signedUrl} alt={`Print ${printIndex + 1} da conversa`} className="max-h-[60vh] w-auto rounded-md object-contain" />
                </a>
              ) : (
                <p className="p-6 text-center text-sm text-muted-foreground">Sem print nesta conversa.</p>
              )}
            </div>
            {myPrints.length > 1 && (
              <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <Button size="icon" variant="ghost" aria-label="Print anterior" onClick={() => setPrintIndex((i) => Math.max(0, i - 1))}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                Print {Math.min(printIndex, myPrints.length - 1) + 1} de {myPrints.length}
                <Button size="icon" variant="ghost" aria-label="Próximo print" onClick={() => setPrintIndex((i) => Math.min(myPrints.length - 1, i + 1))}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
            {!readOnly && (
              <div className="space-y-2">
                <p className="flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/10 p-2 text-xs text-amber-300">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  Confira se nome e número estão cobertos antes de enviar. Os prints ficam só aqui (nunca vão para a IA) e são apagados 90 dias depois de o ciclo encerrar.
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    className="hidden"
                    onChange={async (e) => {
                      const files = Array.from(e.target.files ?? [])
                      e.target.value = ''
                      if (files.length === 0) return
                      const id = current?.id ?? (await persist())
                      if (!current) setCurrentId(id)
                      for (const file of files) await upload.mutateAsync({ clientId, cycleId, conversationId: id, file })
                    }}
                  />
                  <Button type="button" size="sm" variant="outline" disabled={upload.isPending} onClick={() => fileRef.current?.click()}>
                    <ImagePlus className="mr-1 h-4 w-4" /> {upload.isPending ? 'Enviando...' : 'Adicionar print(s)'}
                  </Button>
                  {shownPrint && (
                    <Button type="button" size="sm" variant="ghost" className="text-muted-foreground hover:text-destructive" onClick={() => removePrint.mutate({ print: shownPrint, cycleId })}>
                      <Trash2 className="mr-1 h-4 w-4" /> Apagar este print
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Etiqueta final</Label>
                <Select value={form.final_label ?? ''} disabled={readOnly} onValueChange={(v) => set('final_label', v as FinalLabel)}>
                  <SelectTrigger aria-label="Etiqueta final">
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    {FINAL_LABELS.map((l) => (
                      <SelectItem key={l} value={l}>
                        {FINAL_LABEL_TEXT[l]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="first-response">1ª resposta (min)</Label>
                <Input id="first-response" type="number" min="0" disabled={readOnly} value={form.first_response_minutes} onChange={(e) => set('first_response_minutes', e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Ponto de perda</Label>
              <Select value={form.loss_point ?? ''} disabled={readOnly} onValueChange={(v) => set('loss_point', v as LossPoint)}>
                <SelectTrigger aria-label="Ponto de perda">
                  <SelectValue placeholder="Onde a conversa morreu" />
                </SelectTrigger>
                <SelectContent>
                  {LOSS_POINTS.map((p, i) => (
                    <SelectItem key={p} value={p}>
                      {i + 1}. {LOSS_POINT_LABEL[p]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.loss_point === 'outro' && (
                <Input aria-label="Descreva o ponto de perda" placeholder="Descreva" maxLength={120} disabled={readOnly} value={form.loss_point_other} onChange={(e) => set('loss_point_other', e.target.value)} />
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lead-question">Pergunta ou objeção do lead</Label>
              <Textarea id="lead-question" rows={2} maxLength={300} placeholder="Sem nome nem telefone" disabled={readOnly} value={form.lead_question} onChange={(e) => set('lead_question', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="clinic-answer">O que {business} respondeu</Label>
              <Textarea id="clinic-answer" rows={2} maxLength={300} disabled={readOnly} value={form.clinic_answer} onChange={(e) => set('clinic_answer', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="conversation-notes">Observação (não vai para a IA)</Label>
              <Textarea id="conversation-notes" rows={2} maxLength={500} disabled={readOnly} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex gap-1">
                <Button variant="ghost" size="sm" disabled={index <= 0} onClick={() => go(conversations[index - 1] ?? null)}>
                  <ChevronLeft className="mr-1 h-4 w-4" /> Anterior
                </Button>
                <Button variant="ghost" size="sm" disabled={!current} onClick={() => go(conversations[index + 1] ?? null)}>
                  Próxima <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
              {!readOnly && (
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={save.isPending} onClick={async () => setCurrentId(await persist())}>
                    Salvar
                  </Button>
                  <Button
                    size="sm"
                    disabled={save.isPending}
                    onClick={async () => {
                      await persist()
                      const next = current ? conversations[index + 1] ?? null : null
                      go(next)
                    }}
                  >
                    Salvar e próxima
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
