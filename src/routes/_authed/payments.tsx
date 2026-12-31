import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { PaymentsPage } from '@/payments/pages/PaymentsPage'
import { requireAccess } from '@/lib/access'

/** The open payment stays in the URL, so a notification can link to it. */
const searchSchema = z.object({ payment: z.string().uuid().optional().catch(undefined) })

export const Route = createFileRoute('/_authed/payments')({
  beforeLoad: ({ context }) => requireAccess(context.session, 'payments'),
  validateSearch: searchSchema,
  component: PaymentsPage,
})
