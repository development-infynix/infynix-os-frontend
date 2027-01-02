import { createFileRoute, Outlet } from '@tanstack/react-router'
import { requireAccess } from '@/lib/access'

export const Route = createFileRoute('/_authed/proposals')({
  beforeLoad: ({ context }) => requireAccess(context.session, 'proposals'),
  component: Outlet,
})
