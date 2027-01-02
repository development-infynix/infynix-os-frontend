import { createFileRoute } from '@tanstack/react-router'
import { ProposalsPage } from '@/proposals/pages/ProposalsPage'

export const Route = createFileRoute('/_authed/proposals/')({ component: ProposalsPage })
