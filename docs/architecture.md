# CollabCode architecture

This document maps the supplied deployment, entity-relationship, and use-case diagrams to the implementation. The product remains a React + TypeScript single-page application on Vercel, using Supabase Auth, PostgreSQL, Realtime, and Edge Functions. GitHub supplies OAuth and optional repository/Issue provisioning.

## Deployment

```mermaid
flowchart LR
  Browser[Client web browser\nReact SPA]
  Vercel[Vercel static hosting\nweb/dist]
  Auth[Supabase Auth]
  API[Supabase Data API\nRLS + column privileges]
  Realtime[Supabase Realtime]
  Postgres[(PostgreSQL 17\npublic + private schemas)]
  Edge[provision-github\nDeno Edge Function]
  GitHub[GitHub OAuth + REST API]
  Vercel -->|HTTPS assets| Browser
  Browser <-->|HTTPS sessions| Auth
  Auth <-->|OAuth 2.0| GitHub
  Browser <-->|HTTPS queries and RPCs| API
  API <--> Postgres
  Postgres -->|Published table changes| Realtime
  Realtime -->|WSS| Browser
  Browser -->|JWT + short-lived provider credential over HTTPS| Edge
  Edge -->|Validate user| Auth
  Edge -->|Scoped provisioning operations| Postgres
  Edge -->|Create repository and starter Issues| GitHub
```

Vercel serves static assets only. Database and GitHub authorization run in Supabase. The browser never receives a service-role key. Vercel's `web/vercel.json` rewrites client routes to the HTML shell so deep links such as `/projects/:id` work after refresh.

## Frontend layers

```mermaid
flowchart TD
  Main[main.tsx] --> App[app/app.tsx]
  App --> Provider[app/provider.tsx]
  App --> Router[app/router.tsx]
  Router --> Pages[app/routes]
  Pages --> Projects[features/projects]
  Pages --> Teams[features/teams]
  Pages --> Tasks[features/tasks]
  Pages --> Profiles[features/profiles]
  Pages --> Auth[features/auth]
  Pages --> GitHub[features/github]
  Projects --> Shared[Shared components, hooks, lib, config, types, utils]
  Teams --> Shared
  Tasks --> Shared
  Profiles --> Shared
  Auth --> Shared
  GitHub --> Shared
  Provider --> Shared
```

An arrow indicates an allowed dependency. No feature imports another feature. Pages combine feature components and APIs, while shared modules have no knowledge of pages or product features. A feature may contain `api`, `components`, `hooks`, `types`, or `utils` when needed; unused subfolders are not created.

The shared Supabase client is typed from `types/database.ts`. TanStack Query owns fetched data, retries, and invalidation. React state owns transient controls. There is no separate client database or global state store.

### Routes and composition

| Route                           | Module                                      | Access                                                              |
| ------------------------------- | ------------------------------------------- | ------------------------------------------------------------------- |
| `/`, `/projects`                | `app/routes/explore.tsx`                    | Public discovery                                                    |
| `/people`                       | `app/routes/people.tsx`                     | Public people search                                                |
| `/people/:id`                   | `app/routes/profile.tsx`                    | Public profile + membership-based projects                          |
| `/auth/login`, `/auth/register` | `app/routes/auth.tsx`                       | Email or GitHub sign-in                                             |
| `/auth/callback`                | `AuthCallbackRoute` in the auth route       | PKCE callback completion                                            |
| `/projects/new`                 | `app/routes/create-project.tsx`             | Authenticated                                                       |
| `/projects/:id`                 | `app/routes/project.tsx`                    | Public overview/team; private tasks/manager requests/owner settings |
| `/workspace`                    | `app/routes/workspace.tsx`                  | Authenticated memberships, invitations + outgoing requests          |
| `/notifications`                | `app/routes/notifications.tsx`              | Authenticated recipient inbox                                       |
| `/settings`                     | `ProfileSettingsRoute` in the profile route | Own profile                                                         |

`app/router.tsx` guards authenticated routes, lazily loads pages, and composes the shared shell with profile/session data. Project tabs use `?tab=tasks`, `team`, `requests`, or `settings`. The database independently enforces permissions even if a URL or API call is crafted manually.

## Entity relationships

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : has
  PROFILES ||--o{ PROFILE_TECHNOLOGIES : knows
  TECHNOLOGIES ||--o{ PROFILE_TECHNOLOGIES : describes
  PROFILES ||--o{ PROJECTS : owns
  PROFILES ||--o{ PROJECT_MEMBERS : joins
  PROJECTS ||--|{ PROJECT_MEMBERS : contains
  PROJECTS ||--o{ PROJECT_TECHNOLOGIES : uses
  TECHNOLOGIES ||--o{ PROJECT_TECHNOLOGIES : describes
  PROFILES ||--o{ JOIN_REQUESTS : submits
  PROJECTS ||--o{ JOIN_REQUESTS : receives
  TEMPLATES o|--o{ PROJECTS : initializes
  TEMPLATES ||--o{ TEMPLATE_TASKS : defines
  TEMPLATE_TASKS o|--o{ TASKS : seeds
  PROJECTS ||--o{ TASKS : organizes
  PROJECT_MEMBERS o|--o{ TASKS : assigned
  PROJECTS ||--o| GITHUB_PROVISIONING : reserves
  PROJECTS ||--o{ PROJECT_INVITATIONS : invites
  PROFILES ||--o{ PROJECT_INVITATIONS : receives
  PROFILES ||--o{ PROJECT_INVITATIONS : sends
  TASKS ||--o{ TASK_COMMENTS : discusses
  PROFILES ||--o{ TASK_COMMENTS : authors
  PROFILES ||--o{ NOTIFICATIONS : receives
  PROJECTS ||--o{ NOTIFICATIONS : relates
  TASKS o|--o{ NOTIFICATIONS : references
  PROJECT_INVITATIONS o|--o{ NOTIFICATIONS : alerts
  JOIN_REQUESTS o|--o{ NOTIFICATIONS : alerts
  TASK_COMMENTS o|--o{ NOTIFICATIONS : alerts

  PROFILES {
    uuid id PK,FK
    text username UK
    text full_name
    text headline
    text bio
    text location
    boolean available
    text avatar_url
    text github_username
  }
  PROJECTS {
    uuid id PK
    uuid owner_id FK
    int template_id FK
    text title
    text summary
    text description
    project_status status
    text category
    text experience_level
    text cover_theme
    text github_repo_name
    text github_repo_url
    int tasks_total
    int tasks_done
  }
  PROJECT_MEMBERS {
    uuid project_id PK,FK
    uuid profile_id PK,FK
    member_role role
    timestamptz joined_at
  }
  JOIN_REQUESTS {
    uuid id PK
    uuid project_id FK
    uuid profile_id FK
    text message
    request_status status
    timestamptz reviewed_at
  }
  TASKS {
    uuid id PK
    uuid project_id FK
    uuid assignee_id FK
    int template_task_id FK
    text title
    text description
    task_status status
    int position
    date due_date
    int github_issue_number
    text github_issue_url
  }
  NOTIFICATIONS {
    uuid id PK
    uuid recipient_id FK
    uuid actor_id FK
    uuid project_id FK
    text kind
    uuid task_id FK
    uuid invitation_id FK
    uuid join_request_id FK
    uuid comment_id FK
    text outcome
    timestamptz created_at
    timestamptz read_at
  }
  PROJECT_INVITATIONS {
    uuid id PK
    uuid project_id FK
    uuid profile_id FK
    uuid invited_by FK
    text message
    invitation_status status
    timestamptz created_at
    timestamptz responded_at
  }
  TASK_COMMENTS {
    uuid id PK
    uuid task_id FK
    uuid project_id FK
    uuid author_id FK
    text body
    timestamptz created_at
    timestamptz updated_at
  }
  GITHUB_PROVISIONING {
    uuid project_id PK,FK
    uuid lease_id
    timestamptz locked_until
    timestamptz completed_at
  }
```

The SQL migrations are the authoritative source for exact columns, constraints, defaults, and indexes. Standard creation/update timestamps omitted from the diagram above remain in the relevant tables.

### Deliberate refinements to the supplied ER diagram

| Refinement                                        | Reason                                                                                                                                        |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Add `projects.owner_id`                           | Provide a direct, immutable owner for simple RLS, while retaining the owner membership.                                                       |
| Add public profile headline/location/availability | Support people discovery and the richer profile described in the brief.                                                                       |
| Add project summary/category/experience/color     | Keep discovery cards useful without overloading the description.                                                                              |
| Add trigger-maintained task counters to projects  | Publish aggregate progress while keeping task contents team-only.                                                                             |
| Composite task-assignee membership FK             | An assignee must be a member of that same project; departure clears the assignment.                                                           |
| Add `template_task_id` and uniqueness             | Trace seeded work and prevent duplicate template tasks.                                                                                       |
| Unique `(project_id, profile_id)` join request    | Prevent duplicate introductions; pending/rejected requests can be withdrawn to retry. Former members may also clear an old accepted request.  |
| Omit `github_connections.access_token`            | No persistent provider credentials are needed for this flow. The browser keeps the token only in memory; the function uses it per invocation. |
| Add service-only `github_provisioning`            | Serialize provisioning attempts using an expiring lease; store no tokens.                                                                     |

### Enumerations

| Enum                | Values                                   |
| ------------------- | ---------------------------------------- |
| `project_status`    | `recruiting`, `in_progress`, `completed` |
| `member_role`       | `owner`, `maintainer`, `member`          |
| `request_status`    | `pending`, `accepted`, `rejected`        |
| `task_status`       | `todo`, `in_progress`, `done`            |
| `invitation_status` | `pending`, `accepted`, `declined`        |

## Permissions

| Action                               | Guest | Signed-in non-member | Member         | Maintainer       | Owner                |
| ------------------------------------ | ----- | -------------------- | -------------- | ---------------- | -------------------- |
| Browse projects/profiles/teams       | Yes   | Yes                  | Yes            | Yes              | Yes                  |
| Edit own profile / create project    | No    | Yes                  | Yes            | Yes              | Yes                  |
| Request to join a recruiting project | No    | Yes                  | Already member | Already member   | Already owner        |
| Read requests                        | No    | Own only             | Own only       | Project requests | Project requests     |
| Review join requests                 | No    | No                   | No             | Yes              | Yes                  |
| Send/cancel project invitations      | No    | No                   | No             | Yes              | Yes                  |
| Read/respond to own invitations      | No    | Yes                  | Yes            | Yes              | Yes                  |
| Read/create/edit/move tasks          | No    | No                   | Yes            | Yes              | Yes                  |
| Delete tasks                         | No    | No                   | No             | Yes              | Yes                  |
| Read/add comments                    | No    | No                   | Yes            | Yes              | Yes                  |
| Edit comments                        | No    | No                   | Own only       | Own only         | Own only             |
| Delete comments                      | No    | No                   | Own only       | Any in project   | Any in project       |
| Edit/delete project                  | No    | No                   | No             | No               | Yes                  |
| Change roles/remove others           | No    | No                   | No             | No               | Yes, excluding owner |
| Leave project                        | No    | No                   | Yes            | Yes              | No                   |
| Provision GitHub                     | No    | No                   | No             | No               | Yes, linked identity |

Profiles contain no email address. Email stays in Supabase Auth. Public membership is deliberate; task content and application messages are not public. RLS and column grants protect direct API requests. The UI's disabled buttons and hidden tabs are convenience, not security.

## Use cases

```mermaid
flowchart LR
  Guest[Guest] --> Browse[Search projects and people]
  Guest --> View[View project/profile]
  Guest --> Register[Register or sign in]
  Register --> GitHubLogin[GitHub OAuth]
  User[Authenticated user] --> Browse
  User --> Profile[Edit own profile and skills]
  User --> Create[Create project]
  User --> Request[Send introduction]
  User --> Workspace[Track memberships and request status]
  Member[Team member] --> Tasks[Manage tasks and progress]
  Member --> Leave[Leave team]
  Owner[Project owner] --> Tasks
  Owner --> Settings[Edit or delete project]
  Owner --> Review[Review join requests]
  Owner --> Roles[Manage members and roles]
  Manager[Owner or maintainer] --> Review
  Manager --> Invite[Send or cancel invitation]
  Manager --> DeleteTask[Delete task]
  Manager --> Moderate[Delete others comments]
  User --> Respond[Accept or decline invitation]
  Member --> Comment[Add comments and edit or delete own comments]
  Create -. With template and GitHub authorization .-> Provision[Create repository and starter Issues]
  Owner --> Provision
```

### Creating a project

1. The authenticated page collects the idea, stack, required skills, theme, and optional template.
2. `public.save_project` runs as the caller and inserts the project with `owner_id = auth.uid()`.
3. A private trigger adds the owner membership and copies the approved template's tasks. Task triggers update public progress counters.
4. The same RPC writes technology associations. Any error rolls back the whole transaction.
5. If GitHub provisioning was selected and a provider credential is present, the page invokes `provision-github`. GitHub failure preserves the created CollabCode project and displays a retryable message.

### Accepting an introduction

The owner or a maintainer updates the request's status. RLS authorizes that manager, and a private `BEFORE UPDATE` trigger validates the pending → accepted/rejected transition, inserts membership for acceptance, deletes a matching pending invitation, and assigns `reviewed_at`. All steps commit together. A conflicting second review cannot produce a second membership or silently replace the first decision.

### Task progress and realtime

Members write tasks under RLS. A private trigger applies counter deltas to the project, avoiding a public read of private task descriptions. The project route subscribes to project/membership changes, team-only task/comment changes, and manager-only request/invitation changes. Comment events invalidate the affected task's user-scoped comments query. Workspace subscribes to the current user's invitations, memberships, and requests. Invalidated query results are refetched under the current caller's permissions. A 30-second fallback also handles missed/delete events and reconnects. Drag-and-drop changes task status; dropdowns provide a keyboard-accessible equivalent. Within-column custom ordering is not implemented even though the schema retains `position` for starter order.

### GitHub provisioning

1. Reject unapproved browser origins and unauthenticated callers.
2. Verify the Supabase session with `auth.getUser` and require the authenticated project owner.
3. Verify the GitHub token's `/user` identity matches the linked GitHub identity in Supabase Auth.
4. Claim a five-minute service-only lease for that project.
5. Reuse the linked/deterministically named repository, or create one. External template repositories must be approved in `templates` and marked as templates on GitHub.
6. Persist the repository link immediately. Built-in starters use a single Git tree/commit and a non-forced reference update. `.collabcode.json` makes retries identifiable. Existing source is not overwritten.
7. Match starter Issues by embedded task-ID markers. Create only missing Issues and persist their links.
8. Release the lease. If execution stops abruptly, the lease expires. No rollback deletes GitHub data.

Github Issue markers are metadata inside the body, not executable instructions. User descriptions are rendered as plain React text in the app and are never used as code. The function intentionally does not add collaborators or mirror later Kanban status edits to GitHub.

## UI and accessibility

The page hierarchy emphasizes discovery, then a project overview, then the team's work. Radix Primitives supply interaction behavior while `index.css` owns all visual styling. The desktop shell uses a separate modal Dialog drawer on mobile, with focus containment, Escape dismissal, and trigger focus restoration. Shared `components/ui/modal.tsx` provides titled task-editing dialogs; `confirm-dialog.tsx` uses Alert Dialog with initial focus on Cancel and guards against dismissal during a mutation. Nested confirmations render above the task editor.

Project sections use URL-controlled Radix Tabs: arrow keys move focus, and Enter/Space activates a section. Technology selection uses multi-select Toggle Group with keyboard navigation and visible checkmarks. Forms retain native labels, constraints, and date/select controls. Navigation has a skip link, visible focus indicators, semantic landmarks, and reduced-motion support. Project tasks can move without dragging. External GitHub links are restricted to HTTPS on `github.com`. No Tailwind or Radix Themes styling is used.

Visual inspection remains to be performed in an available browser; responsive CSS is not a substitute for that inspection. No Lighthouse scores are claimed. The W3C Nu validator checked the HTML shell on 2026-11-22 with zero errors; informational trailing-slash messages are not validation errors.

## Notification inbox

The authenticated /notifications route is opened through a bell in the left sidebar and mobile navigation drawer. The badge is an exact unread count; the inbox uses descending created_at/id cursor pagination in batches of 30. Opening an entry marks it read. Clear all removes entries through the displayed newest timestamp, preserving later arrivals; removing an entry never changes its source event.

The notifications feature owns queries, realtime subscription, and rendering. App composition supplies the sidebar count and passes the teams invitation response function into the inbox. Invitation actions use the existing response trigger and update both invitation state and notification read state. The existing Workspace invitation list remains available.

A recipient-only RLS table stores kind, actor, project, optional task/invitation/request/comment references, request outcome, and creation/read timestamps. Client privileges allow select/delete and read_at updates only. Unexposed trigger functions create notifications for invitations, new requests to all current managers, request decisions to the applicant, task assignments, and comments by others on the recipient's assigned tasks. Self-notifications are suppressed for assignments/comments. Existing pending invitations and requests are backfilled once.

No private comment/request body is copied into notifications. Source references cascade away when the source is deleted. Membership removal clears private task/request alerts; demotion clears manager request alerts. Reassignment removes obsolete assignment notifications. Project and task access remains subject to its own authorization.

The publication includes notifications. The layout keeps a recipient-filtered realtime subscription alive across pages, with periodic query refresh as recovery for missed/delete events. Task links open /projects/:id?tab=tasks&task=:taskId directly in the task editor; missing tasks show an unavailable notice.

Rollback-only verification on 2026-11-22 passed all five event types, recipient isolation, read/remove/clear permissions, source preservation, self-comment suppression, and permission-loss cleanup. No fixture data was retained. Browser/multi-browser interaction checks remain pending.

## Invitations and comments

Teams owns invitation APIs and components. App routes compose the profile invite button, Workspace inbox, and the **Invitations sent** section of the manager-only Join requests tab. Declined invitations can be cleared and sent again. Accepted invitations may be cleared by managers after the invitee has left; invitees can dismiss non-pending invitations.

The invitation trigger accepts only a pending-to-accepted/declined response from the invitee, sets the response time, and inserts membership on acceptance. Acceptance deletes the matching pending join request; request acceptance deletes the matching pending invitation. Unique project/profile pairs prevent duplicate invitation records.

Tasks owns comment APIs and the discussion rendered below the task editor's form. Only existing tasks have discussions. Authors can edit comment bodies; managers may delete but cannot edit others' comments. A composite foreign key from `task_comments(task_id, project_id)` to the new unique `tasks(id, project_id)` guarantees the task belongs to the comment's project. Deleting a task cascades to its comments; removing a membership preserves existing comments. Public discovery never exposes comment bodies.

## SEO

`web/public/robots.txt` permits public discovery and discourages crawling authenticated routes. This is crawler guidance, not authorization. `web/public/sitemap.xml` lists only the absolute production URLs for /, /projects, and /people, with daily change frequency. Individual project/profile URLs would require dynamic sitemap generation and are outside this release's scope. The HTML metadata and explore hero naturally mention side project and hackathon discovery.

After deployment, check that /robots.txt returns text/plain and /sitemap.xml returns XML instead of the SPA shell. The frontend has not been deployed by this work, so production asset routing is unverified. The Vercel rewrite explicitly excludes these assets.

## Final-release verification

On 2026-11-22, rollback-only database fixtures exercised invitation and comment workflows under real Postgres authenticated/anonymous roles. Positive and negative permission assertions passed, including member denial of invitations/task deletion/request review and maintainer denial of owner powers. Task/comment foreign-key enforcement and cascades passed. No fixture rows were retained. The live HTTP API returned 401 for anonymous reads of invitations and task comments. Authenticated HTTP API and multi-browser realtime workflows remain to be checked with real sessions. The final production build passes, and the built sitemap parses as XML with the three expected routes.

Supabase's security advisor reports leaked-password protection disabled in Auth ([configuration](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)); no new schema security issues were reported. The comment foreign-key covering-index finding was fixed in a separate migration.

## References

- [Radix Primitives](https://www.radix-ui.com/primitives/docs/overview/introduction)

- [Bulletproof React project structure](https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md)
- [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase Realtime Postgres changes](https://supabase.com/docs/guides/realtime/postgres-changes)
- [Supabase GitHub sign-in](https://supabase.com/docs/guides/auth/social-sign-in/auth-github)
- [GitHub repository/template API](https://docs.github.com/en/rest/repos/repos#create-a-repository-using-a-template)
- [GitHub Git trees and safe branch updates](https://docs.github.com/en/rest/git/trees#create-a-tree)
