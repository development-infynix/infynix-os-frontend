import { createFileRoute } from '@tanstack/react-router'
import { PaymentsPage } from '@/payments/pages/PaymentsPage'
import { requireAccess } from '@/lib/access'

export const Route = createFileRoute('/_authed/payments')({
  beforeLoad: ({ context }) => requireAccess(context.session, 'payments'),
  component: PaymentsPage,
})
