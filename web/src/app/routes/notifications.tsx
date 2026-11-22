import { useQueryClient } from '@tanstack/react-query'
import { NotificationCenter } from '@/features/notifications/components/notification-center'
import { respondToInvitation } from '@/features/teams/api/invitations'
export default function NotificationsRoute() {
  const client = useQueryClient()
  return (
    <NotificationCenter
      onRespond={async (id, status) => {
        await respondToInvitation(id, status)
        await Promise.all([
          client.invalidateQueries({ queryKey: ['invitations'] }),
          client.invalidateQueries({ queryKey: ['projects'] }),
          client.invalidateQueries({ queryKey: ['requests'] }),
        ])
      }}
    />
  )
}
