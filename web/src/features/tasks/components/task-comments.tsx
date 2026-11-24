import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  useTaskComments,
  addComment,
  editComment,
  deleteComment,
} from '@/features/tasks/api/comments'
import { useAuth } from '@/hooks/use-auth'
import { Avatar } from '@/components/ui/avatar'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { ErrorNotice, Loading } from '@/components/ui/feedback'
import { relativeDate } from '@/utils/format'
export function TaskComments({
  taskId,
  projectId,
  canManageTeam,
  onBusyChange,
}: {
  taskId: string
  projectId: string
  canManageTeam: boolean
  onBusyChange: (busy: boolean) => void
}) {
  const { session } = useAuth()
  const comments = useTaskComments(taskId)
  const client = useQueryClient()
  const [body, setBody] = useState('')
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const refresh = () => client.invalidateQueries({ queryKey: ['comments', taskId] })
  const mutation = useMutation({
    mutationFn: ({ id, text }: { id?: string; text: string }) =>
      id ? editComment(id, text) : addComment(taskId, projectId, session!.user.id, text),
    onMutate: () => onBusyChange(true),
    onSuccess: (_data, variables) => {
      if (variables.id) setEditing(null)
      else setBody('')
      void refresh()
    },
    onSettled: () => onBusyChange(false),
  })
  function submit(event: FormEvent, id?: string) {
    event.preventDefault()
    const text = (id ? editing?.body : body)?.trim()
    if (text) mutation.mutate({ id, text })
  }
  return (
    <section className="task-comments" aria-labelledby="task-comments-heading">
      <h3 id="task-comments-heading">Team discussion</h3>
      <ErrorNotice error={comments.error || mutation.error} retry={() => void comments.refetch()} />
      {comments.isLoading ? (
        <Loading />
      ) : (
        <div className="comment-list">
          {!comments.data?.length && !comments.error && (
            <p className="muted">Share an update, ask a question, or help unblock a teammate.</p>
          )}
          {comments.data?.map((comment) => (
            <article className="comment-item" key={comment.id}>
              <div className="comment-heading">
                <Avatar
                  name={comment.author?.full_name}
                  url={comment.author?.avatar_url}
                  size="sm"
                />
                <strong>{comment.author?.full_name || 'Teammate'}</strong>
                <time
                  dateTime={new Date(comment.created_at).toISOString()}
                  title={new Date(comment.created_at).toLocaleString()}
                >
                  {relativeDate(comment.created_at)}
                </time>
                {new Date(comment.updated_at).getTime() >
                  new Date(comment.created_at).getTime() && <small>edited</small>}
              </div>
              {editing?.id === comment.id ? (
                <form onSubmit={(e) => submit(e, comment.id)}>
                  <label>
                    Edit your comment
                    <textarea
                      required
                      maxLength={2000}
                      value={editing.body}
                      onChange={(e) => setEditing({ id: comment.id, body: e.target.value })}
                      disabled={mutation.isPending}
                    />
                  </label>
                  <div className="request-actions">
                    <button
                      type="button"
                      className="button secondary small"
                      disabled={mutation.isPending}
                      onClick={() => setEditing(null)}
                    >
                      Cancel
                    </button>
                    <button
                      className="button primary small"
                      disabled={mutation.isPending || !editing.body.trim()}
                    >
                      Save comment
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <p className="prose comment-body">{comment.body}</p>
                  <div className="comment-actions">
                    {comment.author_id === session?.user.id && (
                      <button
                        type="button"
                        className="text-button"
                        disabled={mutation.isPending}
                        onClick={() => setEditing({ id: comment.id, body: comment.body })}
                      >
                        Edit
                      </button>
                    )}
                    {(comment.author_id === session?.user.id || canManageTeam) && (
                      <button
                        type="button"
                        className="text-button"
                        disabled={mutation.isPending}
                        onClick={() => {
                          setDeleting(comment.id)
                          onBusyChange(true)
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </>
              )}
            </article>
          ))}
        </div>
      )}
      <form onSubmit={submit}>
        <label>
          Add a comment
          <textarea
            required
            maxLength={2000}
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            disabled={mutation.isPending}
            placeholder="Keep the conversation moving."
          />
        </label>
        <div className="form-actions">
          <small className="muted">{body.length}/2000</small>
          <button
            className="button primary small"
            disabled={mutation.isPending || !body.trim() || Boolean(comments.error)}
          >
            {mutation.isPending ? 'Saving…' : 'Comment'}
          </button>
        </div>
      </form>
      {deleting && (
        <ConfirmDialog
          title="Delete this comment?"
          description="This permanently removes the comment from the team discussion."
          label="Delete comment"
          onClose={() => {
            setDeleting(null)
            onBusyChange(false)
          }}
          onConfirm={async () => {
            await deleteComment(deleting)
            await refresh()
          }}
        />
      )}
    </section>
  )
}
