import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useInvitableProjects, sendInvitation } from '@/features/teams/api/invitations'
import { useAuth } from '@/hooks/use-auth'
import { Modal } from '@/components/ui/modal'
import { ErrorNotice, Loading } from '@/components/ui/feedback'
export function InviteDialog({
  profileId,
  name,
  onClose,
  onSent,
}: {
  profileId: string
  name: string
  onClose: () => void
  onSent: () => void
}) {
  const projects = useInvitableProjects(profileId)
  const { session } = useAuth()
  const client = useQueryClient()
  const [projectId, setProjectId] = useState('')
  const mutation = useMutation({
    mutationFn: ({ id, message }: { id: string; message: string }) =>
      sendInvitation(id, profileId, session!.user.id, message),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['invitations'] })
      onSent()
      onClose()
    },
  })
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    mutation.mutate({ id: String(form.get('project')), message: String(form.get('message')) })
  }
  return (
    <Modal
      title={`Invite ${name}`}
      description="Choose a project and share why you would like to build together."
      busy={mutation.isPending}
      onClose={onClose}
    >
      <ErrorNotice error={projects.error || mutation.error} />
      {projects.isLoading ? (
        <Loading />
      ) : (
        <form onSubmit={submit}>
          <label>
            Project
            <select
              required
              name="project"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              disabled={mutation.isPending}
            >
              <option value="">Choose a project</option>
              {projects.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>
          {!projects.data?.length && !projects.error && (
            <p className="muted">
              No available projects. They may already be a member or have a pending invitation.
            </p>
          )}
          <label>
            A personal note (optional)
            <textarea name="message" maxLength={1000} rows={4} disabled={mutation.isPending} />
          </label>
          <div className="form-actions">
            <button
              type="button"
              className="button secondary"
              disabled={mutation.isPending}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              className="button primary"
              disabled={mutation.isPending || !projects.data?.some((p) => p.id === projectId)}
            >
              {mutation.isPending ? 'Sending…' : 'Send invitation'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}
