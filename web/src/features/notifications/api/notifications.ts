import { useEffect } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/use-auth'

const selection =
  '*,projects(id,title),actor:profiles!notifications_actor_id_fkey(id,full_name),tasks(id,title),project_invitations(id,status),join_requests(id,status)' as const
type Cursor = { createdAt: string; id: string }
async function fetchNotifications(userId: string, cursor: Cursor | null) {
  let query = supabase
    .from('notifications')
    .select(selection)
    .eq('recipient_id', userId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(31)
  if (cursor)
    query = query.or(
      `created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`,
    )
  const { data, error } = await query
  if (error) throw error
  return {
    items: data.slice(0, 30),
    next: data.length > 30 ? { createdAt: data[29].created_at, id: data[29].id } : undefined,
  }
}
export type NotificationItem = Awaited<ReturnType<typeof fetchNotifications>>['items'][number]
export function useNotifications() {
  const { session } = useAuth()
  return useInfiniteQuery({
    queryKey: ['notifications', 'list', session?.user.id],
    enabled: Boolean(session),
    initialPageParam: null as Cursor | null,
    queryFn: ({ pageParam }) => fetchNotifications(session!.user.id, pageParam),
    getNextPageParam: (page) => page.next,
    refetchInterval: 30_000,
  })
}
export function useUnreadNotificationCount() {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['notifications', 'unread', session?.user.id],
    enabled: Boolean(session),
    refetchInterval: 30_000,
    queryFn: async () => {
      const { count, error } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('recipient_id', session!.user.id)
        .is('read_at', null)
      if (error) throw error
      return count ?? 0
    },
  })
}
export function useNotificationRealtime() {
  const { session } = useAuth()
  const client = useQueryClient()
  useEffect(() => {
    if (!session) return
    const refresh = () => {
      void client.invalidateQueries({ queryKey: ['notifications'] })
    }
    const channel = supabase
      .channel('notifications:' + session.user.id)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: 'recipient_id=eq.' + session.user.id,
        },
        refresh,
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') refresh()
      })
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [session?.user.id, client])
}
export async function markNotificationRead(id: string) {
  const { error } = await supabase
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', id)
    .is('read_at', null)
  if (error) throw error
}
export async function removeNotification(id: string) {
  const { error } = await supabase.from('notifications').delete().eq('id', id)
  if (error) throw error
}
export async function clearNotifications(userId: string, through: string) {
  // Preserve notifications delivered after the user opened the confirmation.
  const { error } = await supabase
    .from('notifications')
    .delete()
    .eq('recipient_id', userId)
    .lte('created_at', through)
  if (error) throw error
}
