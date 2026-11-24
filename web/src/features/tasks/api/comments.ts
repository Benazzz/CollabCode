import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/hooks/use-auth'
export function useTaskComments(taskId: string) {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['comments', taskId, session?.user.id],
    enabled: Boolean(session),
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('task_comments')
        .select('*,author:profiles(id,full_name,avatar_url)')
        .eq('task_id', taskId)
        .order('created_at')
        .order('id')
      if (error) throw error
      return data
    },
  })
}
export async function addComment(
  taskId: string,
  projectId: string,
  authorId: string,
  body: string,
) {
  const { error } = await supabase
    .from('task_comments')
    .insert({ task_id: taskId, project_id: projectId, author_id: authorId, body: body.trim() })
  if (error) throw error
}
export async function editComment(id: string, body: string) {
  const { data, error } = await supabase
    .from('task_comments')
    .update({ body: body.trim() })
    .eq('id', id)
    .select('id')
  if (error) throw error
  if (!data.length) throw new Error('This comment is no longer available or you cannot edit it.')
}
export async function deleteComment(id: string) {
  const { data, error } = await supabase.from('task_comments').delete().eq('id', id).select('id')
  if (error) throw error
  if (!data.length) throw new Error('This comment is no longer available or you cannot delete it.')
}
