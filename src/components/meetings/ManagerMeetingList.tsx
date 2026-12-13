import { Calendar, CheckCircle2 } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { DeleteItemButton } from '@/components/shared/DeleteItemButton'
import type { ManagerMeetingRecord } from '@/hooks/useManagerPortalData'
import { useCancelManagerMeeting, useCompleteManagerMeeting, useDeleteManagerMeeting } from '@/hooks/useManagerPortalData'
import { formatDateTime } from '@/lib/format'
import { meetingStatusLabels, meetingStatusStyles } from '@/lib/status-styles'
import { cn } from '@/lib/utils'

/** Reunião ainda "Agendada" 24 h depois do horário (também gera aviso no
 * celular — notifications/tick, migration-123). */
export const isMeetingOverdue = (m: { status: string; date: string | null }, now: number = Date.now()) =>
  m.status === 'scheduled' && !!m.date && new Date(m.date).getTime() < now - 24 * 60 * 60 * 1000
import { CancelMeetingDialog } from './CancelMeetingDialog'

interface ManagerMeetingListProps {
  meetings: ManagerMeetingRecord[]
}

export function ManagerMeetingList({ meetings }: ManagerMeetingListProps) {
  const cancelMeeting = useCancelManagerMeeting()
  const deleteMeeting = useDeleteManagerMeeting()
  const completeMeeting = useCompleteManagerMeeting()

  async function handleComplete(meetingId: string) {
    try {
      await completeMeeting.mutateAsync(meetingId)
      toast.success('Reunião concluída.')
    } catch {
      // erro já avisado pelo onError do hook
    }
  }

  return (
    <Card className="rounded-xl border border-[#1A2540] bg-[#131C31] p-5 hover:border-purple-600/30 md:p-6">
      <CardHeader className="p-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <Calendar className="h-4 w-4 text-purple-400" />
          Reuniões
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 p-0 pt-4">
        {meetings.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma reunião encontrada.</p>}
        {meetings.map((meeting) => (
          <div
            key={meeting.id}
            data-overdue={isMeetingOverdue(meeting) || undefined}
            className={cn(
              'flex flex-wrap items-center justify-between gap-3 rounded-lg border border-transparent bg-secondary/50 px-3 py-2',
              isMeetingOverdue(meeting) && 'border-red-500/40 bg-red-500/10',
            )}
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">{meeting.title}</p>
              <p className="text-xs text-muted-foreground">
                {meeting.client?.name ?? 'Cliente'} · {formatDateTime(meeting.date)}
              </p>
              {meeting.meeting_link && (
                <a
                  href={meeting.meeting_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-purple-400 hover:underline"
                >
                  Link da reunião
                </a>
              )}
              {meeting.status === 'cancelled' && meeting.cancellation_reason && (
                <p className="mt-1 text-xs text-muted-foreground">Motivo: {meeting.cancellation_reason}</p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {isMeetingOverdue(meeting) ? (
                <Badge className="border-red-500/20 bg-red-500/10 text-red-400">Atrasada</Badge>
              ) : (
                <Badge className={meetingStatusStyles[meeting.status]}>
                  {meetingStatusLabels[meeting.status] ?? meeting.status}
                </Badge>
              )}
              {meeting.status === 'scheduled' && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleComplete(meeting.id)}
                    disabled={completeMeeting.isPending}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Concluir
                  </Button>
                  <CancelMeetingDialog
                    meetingTitle={meeting.title}
                    onCancel={(reason) => cancelMeeting.mutateAsync({ meetingId: meeting.id, reason })}
                  />
                </>
              )}
              {(meeting.status === 'completed' ||
                (meeting.status === 'cancelled' && meeting.cancelled_by_role === 'cliente')) && (
                <DeleteItemButton
                  label={`a reunião "${meeting.title}"`}
                  onDelete={() => deleteMeeting.mutateAsync(meeting.id)}
                />
              )}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
