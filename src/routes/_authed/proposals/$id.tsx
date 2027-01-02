import { createFileRoute } from '@tanstack/react-router'
import { ProposalPage } from '@/proposals/pages/ProposalPage'

export const Route = createFileRoute('/_authed/proposals/$id')({ component: ProposalRoute })

function ProposalRoute() {
  const { id } = Route.useParams()
  // Keyed: duplicating opens another document on the same route.
  return <ProposalPage key={id} id={id} />
}
