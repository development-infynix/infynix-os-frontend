import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import { api } from './api'

/** A business the company sells to: the subject of opportunities (backend docs/pipeline-module.md Part 7). */
export interface Company {
  id: string
  name: string
  website: string | null
  /** The website's host, worked out by the server ("acme.com"). */
  domain: string | null
  email: string | null
  /** The person to talk to; `phone` is their number. */
  contactName: string
  phone: string | null
  gstin: string | null
  /** GST state code: 32 is Kerala. */
  stateCode: string | null
  customDetails: Record<string, string | number | boolean | null>
  /** The import that created it; null when added by hand. */
  importId: string | null
  createdAt: string
  updatedAt: string
}

export interface CompanyInput {
  name: string
  contactName: string
  website?: string | null
  email?: string | null
  phone?: string | null
  /** Blank clears it. */
  gstin?: string
  stateCode?: string
  customDetails?: Company['customDetails']
}

/** Rows per page of the companies table (the server caps it at 100). */
export const COMPANIES_PAGE_SIZE = 100

/** Every companies query: invalidate this after any change. */
export const COMPANIES_KEY = ['companies'] as const

export interface CompaniesPage {
  items: Company[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export const companiesPageQuery = (page: number, q = '', importId: string | null = null) =>
  queryOptions({
    queryKey: [...COMPANIES_KEY, 'page', page, q, importId],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(COMPANIES_PAGE_SIZE) })
      if (q) params.set('q', q)
      if (importId) params.set('importId', importId)
      return api<CompaniesPage>(`/companies?${params.toString()}`)
    },
    placeholderData: keepPreviousData,
  })

export const companyQuery = (id: string) =>
  queryOptions({
    queryKey: [...COMPANIES_KEY, 'one', id],
    queryFn: () => api<Company>(`/companies/${id}`),
    retry: false,
  })

/**
 * Companies with exactly this name (ignoring case and spaces). Only a
 * warning: branches and different firms can share a name.
 */
export const similarCompaniesQuery = (name: string, excludeId?: string) =>
  queryOptions({
    queryKey: [...COMPANIES_KEY, 'similar', name.trim().toLowerCase(), excludeId ?? null],
    queryFn: () => {
      const params = new URLSearchParams({ name: name.trim() })
      if (excludeId) params.set('excludeId', excludeId)
      return api<{ items: { id: string; name: string; domain: string | null }[] }>(
        `/companies/similar?${params.toString()}`,
      ).then((result) => result.items)
    },
    enabled: name.trim().length > 0,
    staleTime: 10_000,
  })

export const addCompany = (input: CompanyInput) =>
  api<Company>('/companies', { method: 'POST', body: JSON.stringify(input) })

export const updateCompany = (id: string, patch: Partial<CompanyInput>) =>
  api<Company>(`/companies/${id}`, { method: 'PATCH', body: JSON.stringify(patch) })

export const removeCompany = (id: string) => api<void>(`/companies/${id}`, { method: 'DELETE' })

const DELETE_CHUNK = 500

/** Deletes any number of companies, 500 per request, one after another. */
export async function removeCompaniesInChunks(ids: string[]): Promise<number> {
  let deleted = 0
  for (let index = 0; index < ids.length; index += DELETE_CHUNK) {
    const result = await api<{ deleted: number }>('/companies', {
      method: 'DELETE',
      body: JSON.stringify({ ids: ids.slice(index, index + DELETE_CHUNK) }),
    })
    deleted += result.deleted
  }
  return deleted
}

/** "https://www.acme.com/about" → "acme.com", for display. */
export const websiteLabel = (company: Pick<Company, 'website' | 'domain'>) =>
  company.domain ?? company.website ?? ''

/** "https://www.acme.com/" → "acme.com/…" without protocol, www. or a trailing slash, for display. */
export const shortWebsite = (website: string) =>
  website
    .trim()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/$/, '')

/** A link the browser can open: adds https:// when the website has no protocol. */
export const websiteHref = (website: string) =>
  /^[a-z][a-z0-9+.-]*:\/\//i.test(website) ? website : `https://${website}`
