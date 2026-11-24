import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { IncomingInvitations } from '@/features/teams/components/incoming-invitations'
import { Plus } from 'lucide-react'
import { Link } from 'react-router'
import { useUserProjects } from '@/features/projects/api/projects'
import { ProjectCard } from '@/features/projects/components/project-card'
import { OutgoingRequests } from '@/features/teams/components/requests-panel'
import { EmptyState, ErrorNotice, Loading, PageHeading } from '@/components/ui/feedback'
import { useAuth } from '@/hooks/use-auth'

export default function WorkspaceRoute() {
  const { session } = useAuth()
  const projects = useUserProjects(session?.user.id)
  const mine = projects.data || []
  const client = useQueryClient()
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['projects'] })
    void client.invalidateQueries({ queryKey: ['requests'] })
  }
  useEffect(() => {
    if (!session) return
    const invalidate = () => {
      void client.invalidateQueries({ queryKey: ['invitations'] })
      void client.invalidateQueries({ queryKey: ['projects'] })
      void client.invalidateQueries({ queryKey: ['requests'] })
    }
    const channel = supabase
      .channel('workspace:' + session.user.id)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'project_invitations',
          filter: 'profile_id=eq.' + session.user.id,
        },
        invalidate,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'project_members',
          filter: 'profile_id=eq.' + session.user.id,
        },
        invalidate,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'join_requests',
          filter: 'profile_id=eq.' + session.user.id,
        },
        invalidate,
      )
      .subscribe()
    const timer = window.setInterval(invalidate, 30_000)
    return () => {
      void supabase.removeChannel(channel)
      window.clearInterval(timer)
    }
  }, [session?.user.id, client])
  return (
    <>
      <PageHeading
        eyebrow="YOUR IDEAS, TAKING SHAPE"
        title="A little space to build."
        action={
          <Link to="/projects/new" className="button primary">
            <Plus size={17} />
            New project
          </Link>
        }
      >
        The teams you’re part of, and the next steps you’ll take together.
      </PageHeading>
      <ErrorNotice error={projects.error} retry={() => void projects.refetch()} />
      {projects.isLoading ? (
        <Loading />
      ) : mine.length ? (
        <>
          <div className="section-heading">
            <h2>Your projects</h2>
          </div>
          <div className="project-grid workspace-grid">
            {mine.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </div>
        </>
      ) : (
        !projects.error && (
          <EmptyState
            title="Your next chapter is waiting."
            action={
              <Link to="/projects" className="button secondary">
                Explore projects
              </Link>
            }
          >
            Create a project of your own or introduce yourself to a team that inspires you.
          </EmptyState>
        )
      )}
      <IncomingInvitations onChange={refresh} />
      <OutgoingRequests />
    </>
  )
}
