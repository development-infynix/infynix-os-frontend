import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { CompaniesPage } from '@/companies/pages/CompaniesPage'
import { requireAccess } from '@/lib/access'

/** Page, search and import filter stay in the URL (back button, shared links). */
const searchSchema = z.object({
  page: z.coerce.number().int().min(1).optional().catch(undefined),
  q: z.string().optional().catch(''),
  importId: z.string().uuid().optional().catch(undefined),
})

export const Route = createFileRoute('/_authed/companies')({
  beforeLoad: ({ context }) => requireAccess(context.session, 'companies'),
  validateSearch: searchSchema,
  component: CompaniesPage,
})
