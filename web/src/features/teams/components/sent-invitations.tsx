import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useProjectInvitations, cancelInvitation } from '@/features/teams/api/invitations'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { ErrorNotice, Loading } from '@/components/ui/feedback'
import type { Member } from '@/types/domain'
export function SentInvitations({ projectId, members }: { projectId: string; members: Member[] }) {
  const invitations = useProjectInvitations(projectId)
  const client = useQueryClient()
  const [clearing, setClearing] = useState<{ id: string; pending: boolean } | null>(null)
  return (
    <section className="panel">
      <h2>Invitations sent</h2>
      <p className="muted">
        Invite developers from their profile. Clear a declined invitation before sending another.
      </p>
      <ErrorNotice error={invitations.error} retry={() => void invitations.refetch()} />
      {invitations.isLoading ? (
        <Loading />
      ) : !invitations.data?.length ? (
        <p>No invitations sent yet.</p>
      ) : (
        <div className="requests-list">
          {invitations.data.map((invitation) => (
            <article className="request-card" key={invitation.id}>
              <div className="request-heading">
                <Link to={`/people/${invitation.profile_id}`}>
                  {invitation.invitee?.full_name || 'Developer'}
                </Link>
                <span className={`request-status ${invitation.status}`}>{invitation.status}</span>
              </div>
              {invitation.message && <p className="prose">{invitation.message}</p>}
              {(invitation.status !== 'accepted' ||
                !members.some((m) => m.profile_id === invitation.profile_id)) && (
                <button
                  className="button secondary small"
                  onClick={() =>
                    setClearing({ id: invitation.id, pending: invitation.status === 'pending' })
                  }
                >
                  {invitation.status === 'pending' ? 'Cancel invitation' : 'Clear invitation'}
                </button>
              )}
            </article>
          ))}
        </div>
      )}
      {clearing && (
        <ConfirmDialog
          title={clearing.pending ? 'Cancel this invitation?' : 'Clear this invitation?'}
          description="This removes the invitation record so you can invite this person again."
          label={clearing.pending ? 'Cancel invitation' : 'Clear invitation'}
          onClose={() => setClearing(null)}
          onConfirm={async () => {
            await cancelInvitation(clearing.id)
            void client.invalidateQueries({ queryKey: ['invitations'] })
          }}
        />
      )}
    </section>
  )
}
