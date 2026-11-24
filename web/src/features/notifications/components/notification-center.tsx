import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import {
  Bell,
  UserPlus,
  ListTodo,
  MessageSquare,
  CheckCircle,
  Trash2,
  ArrowUpRight,
} from 'lucide-react'
import {
  useNotifications,
  markNotificationRead,
  removeNotification,
  clearNotifications,
  type NotificationItem,
} from '@/features/notifications/api/notifications'
import { useAuth } from '@/hooks/use-auth'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { EmptyState, ErrorNotice, Loading, PageHeading } from '@/components/ui/feedback'
import { relativeDate } from '@/utils/format'

function details(item: NotificationItem) {
  const actor = item.actor?.full_name || 'A teammate'
  const project = item.projects?.title || 'Project'
  switch (item.kind) {
    case 'invitation':
      return { title: `${actor} invited you to a project`, text: project, Icon: UserPlus }
    case 'join_request':
      return { title: `${actor} wants to join your project`, text: project, Icon: UserPlus }
    case 'request_result':
      return { title: `Your join request was ${item.outcome}`, text: project, Icon: CheckCircle }
    case 'task_assignment':
      return {
        title: `${actor} assigned you a task`,
        text: `${project} · ${item.tasks?.title || 'Task'}`,
        Icon: ListTodo,
      }
    default:
      return {
        title: `${actor} commented on your task`,
        text: `${project} · ${item.tasks?.title || 'Task'}`,
        Icon: MessageSquare,
      }
  }
}
function destination(item: NotificationItem) {
  if (item.task_id) return `/projects/${item.project_id}?tab=tasks&task=${item.task_id}`
  if (item.kind === 'join_request') return `/projects/${item.project_id}?tab=requests`
  return `/projects/${item.project_id}`
}
export function NotificationCenter({
  onRespond,
}: {
  onRespond: (id: string, status: 'accepted' | 'declined') => Promise<void>
}) {
  const query = useNotifications()
  const { session } = useAuth()
  const client = useQueryClient()
  const [confirm, setConfirm] = useState<{
    kind: 'remove' | 'clear' | 'decline'
    id?: string
    through?: string
  } | null>(null)
  const [notice, setNotice] = useState('')
  const refresh = () => client.invalidateQueries({ queryKey: ['notifications'] })
  const read = useMutation({ mutationFn: markNotificationRead, onSuccess: () => void refresh() })
  const accept = useMutation({
    mutationFn: (id: string) => onRespond(id, 'accepted'),
    onSuccess: () => {
      setNotice('Invitation accepted. Open the project to meet your team.')
      void refresh()
    },
  })
  const items = query.data?.pages.flatMap((page) => page.items) || []
  return (
    <>
      <PageHeading
        eyebrow="YOUR COMMUNITY, IN ONE PLACE"
        title="Notifications"
        action={
          items.length ? (
            <button
              className="button secondary"
              onClick={() => setConfirm({ kind: 'clear', through: items[0].created_at })}
            >
              <Trash2 size={16} />
              Clear all
            </button>
          ) : undefined
        }
      >
        Invitations, requests, assignments, and conversations from your teams.
      </PageHeading>
      {notice && (
        <div className="notice success" role="status">
          {notice}
        </div>
      )}
      <ErrorNotice
        error={query.error || read.error || accept.error}
        retry={() => void query.refetch()}
      />
      {query.isLoading ? (
        <Loading label="Opening your notifications…" />
      ) : items.length ? (
        <div className="notification-list">
          {items.map((item) => {
            const { title, text, Icon } = details(item)
            const invitation = item.project_invitations
            return (
              <article
                key={item.id}
                className={`notification-card ${item.read_at ? '' : 'notification-unread'}`}
              >
                <span className="notification-icon" aria-hidden="true">
                  <Icon size={21} />
                </span>
                <div className="notification-content">
                  <Link
                    className="notification-link"
                    to={destination(item)}
                    onClick={() => {
                      if (!item.read_at) read.mutate(item.id)
                    }}
                  >
                    <span className="notification-title">
                      {title}
                      {!item.read_at && (
                        <span className="notification-unread-dot" role="img" aria-label="Unread" />
                      )}
                    </span>
                    <span className="notification-summary">
                      {text}
                      <ArrowUpRight size={14} />
                    </span>
                  </Link>
                  <div className="notification-meta">
                    <time
                      dateTime={new Date(item.created_at).toISOString()}
                      title={new Date(item.created_at).toLocaleString()}
                    >
                      {relativeDate(item.created_at)}
                    </time>
                    {item.kind === 'invitation' && invitation && (
                      <span className={`request-status ${invitation.status}`}>
                        {invitation.status}
                      </span>
                    )}
                    {item.kind === 'join_request' && item.join_requests && (
                      <span className={`request-status ${item.join_requests.status}`}>
                        {item.join_requests.status}
                      </span>
                    )}
                  </div>
                  {item.kind === 'invitation' && invitation?.status === 'pending' && (
                    <div className="notification-actions">
                      <button
                        className="button primary small"
                        disabled={accept.isPending}
                        onClick={() => accept.mutate(invitation.id)}
                      >
                        {accept.isPending && accept.variables === invitation.id
                          ? 'Joining…'
                          : 'Accept invitation'}
                      </button>
                      <button
                        className="button secondary small"
                        disabled={accept.isPending}
                        onClick={() => setConfirm({ kind: 'decline', id: invitation.id })}
                      >
                        Decline
                      </button>
                    </div>
                  )}
                </div>
                <button
                  className="icon-button"
                  aria-label={`Remove notification: ${title}`}
                  onClick={() => setConfirm({ kind: 'remove', id: item.id })}
                >
                  <Trash2 size={17} />
                </button>
              </article>
            )
          })}
          {query.hasNextPage && (
            <button
              className="button secondary"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              {query.isFetchingNextPage ? 'Loading…' : 'Load older notifications'}
            </button>
          )}
        </div>
      ) : (
        !query.error && (
          <EmptyState
            title="You’re all caught up."
            action={
              <Link className="button secondary" to="/projects">
                <Bell size={16} />
                Explore projects
              </Link>
            }
          >
            New invitations, requests, task assignments, and comments on tasks assigned to you will
            appear here.
          </EmptyState>
        )
      )}
      {confirm && (
        <ConfirmDialog
          title={
            confirm.kind === 'clear'
              ? 'Clear all notifications?'
              : confirm.kind === 'decline'
                ? 'Decline this invitation?'
                : 'Remove this notification?'
          }
          description={
            confirm.kind === 'decline'
              ? 'You will not join this project. The team can invite you again later.'
              : 'This only clears your inbox. Your invitations, projects, tasks, and comments will stay in place.'
          }
          label={
            confirm.kind === 'clear'
              ? 'Clear all notifications'
              : confirm.kind === 'decline'
                ? 'Decline invitation'
                : 'Remove notification'
          }
          onClose={() => setConfirm(null)}
          onConfirm={async () => {
            if (confirm.kind === 'clear')
              await clearNotifications(session!.user.id, confirm.through!)
            else if (confirm.kind === 'remove') await removeNotification(confirm.id!)
            else await onRespond(confirm.id!, 'declined')
            setNotice(
              confirm.kind === 'decline'
                ? 'Invitation declined.'
                : confirm.kind === 'clear'
                  ? 'Notifications cleared.'
                  : 'Notification removed.',
            )
            await refresh()
          }}
        />
      )}
    </>
  )
}
