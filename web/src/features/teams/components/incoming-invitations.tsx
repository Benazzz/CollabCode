import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import {
  useIncomingInvitations,
  respondToInvitation,
  cancelInvitation,
} from '@/features/teams/api/invitations'
import { Avatar } from '@/components/ui/avatar'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { ErrorNotice } from '@/components/ui/feedback'
import { relativeDate } from '@/utils/format'
export function IncomingInvitations({ onChange }: { onChange: () => void }) {
  const invitations = useIncomingInvitations()
  const client = useQueryClient()
  const [declining, setDeclining] = useState<string | null>(null)
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['invitations'] })
    onChange()
  }
  const response = useMutation({
    mutationFn: (id: string) => respondToInvitation(id, 'accepted'),
    onSuccess: refresh,
  })
  const clear = useMutation({ mutationFn: cancelInvitation, onSuccess: refresh })
  if (invitations.error)
    return <ErrorNotice error={invitations.error} retry={() => void invitations.refetch()} />
  if (!invitations.data?.length) return null
  return (
    <section className="panel">
      <h2>Your invitations</h2>
      <ErrorNotice error={response.error || clear.error} />
      <div className="requests-list">
        {invitations.data.map((invitation) => (
          <article className="request-card" key={invitation.id}>
            <div className="request-heading">
              <div className="member-person">
                <Avatar name={invitation.inviter?.full_name} url={invitation.inviter?.avatar_url} />
                <div>
                  <strong>{invitation.inviter?.full_name || 'A teammate'}</strong>
                  <span>{relativeDate(invitation.created_at)}</span>
                </div>
              </div>
              <span className={`request-status ${invitation.status}`}>{invitation.status}</span>
            </div>
            <h3>
              <Link to={`/projects/${invitation.project_id}`}>
                {invitation.projects?.title || 'View project'}
              </Link>
            </h3>
            {invitation.message && <p className="prose">{invitation.message}</p>}
            <div className="request-actions">
              {invitation.status === 'pending' ? (
                <>
                  <button
                    className="button secondary small"
                    disabled={response.isPending}
                    onClick={() => setDeclining(invitation.id)}
                  >
                    Decline
                  </button>
                  <button
                    className="button primary small"
                    disabled={response.isPending}
                    onClick={() => response.mutate(invitation.id)}
                  >
                    {response.isPending && response.variables === invitation.id
                      ? 'Joining…'
                      : 'Accept invitation'}
                  </button>
                </>
              ) : (
                <>
                  {invitation.status === 'accepted' && (
                    <Link
                      className="button primary small"
                      to={`/projects/${invitation.project_id}`}
                    >
                      Open project
                    </Link>
                  )}
                  <button
                    className="button secondary small"
                    disabled={clear.isPending}
                    onClick={() => clear.mutate(invitation.id)}
                  >
                    Dismiss
                  </button>
                </>
              )}
            </div>
          </article>
        ))}
      </div>
      {declining && (
        <ConfirmDialog
          title="Decline this invitation?"
          description="You will not join this project. The team can invite you again later."
          label="Decline invitation"
          onClose={() => setDeclining(null)}
          onConfirm={async () => {
            await respondToInvitation(declining, 'declined')
            refresh()
          }}
        />
      )}
    </section>
  )
}
