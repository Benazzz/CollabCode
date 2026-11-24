import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/use-auth'

const selection =
  '*,projects(id,title),inviter:profiles!project_invitations_invited_by_fkey(id,full_name,avatar_url),invitee:profiles!project_invitations_profile_id_fkey(id,full_name,avatar_url)' as const
export function useIncomingInvitations() {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['invitations', 'incoming', session?.user.id],
    enabled: Boolean(session),
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('project_invitations')
        .select(selection)
        .eq('profile_id', session!.user.id)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}
export function useProjectInvitations(projectId: string) {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['invitations', 'project', projectId, session?.user.id],
    enabled: Boolean(session),
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('project_invitations')
        .select(selection)
        .eq('project_id', projectId)
        .order('created_at', { ascending: false })
      if (error) throw error
      return data
    },
  })
}
export function useInvitableProjects(profileId?: string) {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['invitations', 'invitable', profileId, session?.user.id],
    enabled: Boolean(profileId && session && profileId !== session.user.id),
    refetchInterval: 30_000,
    queryFn: async () => {
      const managed = await supabase
        .from('project_members')
        .select('project_id')
        .eq('profile_id', session!.user.id)
        .in('role', ['owner', 'maintainer'])
      if (managed.error) throw managed.error
      if (!managed.data.length) return []
      const ids = managed.data.map((m) => m.project_id)
      const [projects, members, invitations] = await Promise.all([
        supabase
          .from('projects')
          .select('id,title')
          .in('id', ids)
          .neq('status', 'completed')
          .order('title'),
        supabase
          .from('project_members')
          .select('project_id')
          .eq('profile_id', profileId!)
          .in('project_id', ids),
        supabase
          .from('project_invitations')
          .select('project_id')
          .eq('profile_id', profileId!)
          .in('project_id', ids)
          .eq('status', 'pending'),
      ])
      if (projects.error) throw projects.error
      if (members.error) throw members.error
      if (invitations.error) throw invitations.error
      const excluded = new Set([...members.data, ...invitations.data].map((row) => row.project_id))
      return projects.data.filter((p) => !excluded.has(p.id))
    },
  })
}
export async function sendInvitation(
  projectId: string,
  profileId: string,
  invitedBy: string,
  message: string,
) {
  const { error } = await supabase
    .from('project_invitations')
    .insert({
      project_id: projectId,
      profile_id: profileId,
      invited_by: invitedBy,
      message: message.trim(),
    })
  if (error?.code === '23505')
    throw new Error(
      'This person already has an invitation to this project. Clear the previous invitation in Join requests before inviting them again.',
    )
  if (error) throw error
}
export async function respondToInvitation(id: string, status: 'accepted' | 'declined') {
  const { data, error } = await supabase
    .from('project_invitations')
    .update({ status })
    .eq('id', id)
    .select('id')
  if (error) throw error
  if (!data.length) throw new Error('This invitation is no longer available.')
}
export async function cancelInvitation(id: string) {
  const { data, error } = await supabase
    .from('project_invitations')
    .delete()
    .eq('id', id)
    .select('id')
  if (error) throw error
  if (!data.length) throw new Error('This invitation cannot be cleared.')
}
