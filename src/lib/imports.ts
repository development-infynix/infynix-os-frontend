import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query'
import type { PipelineKind } from '@/crm/types'
import { api } from './api'
import { CLIENTS_KEY, CLIENT_IMPORTS_KEY, IMPORTS_SEARCH_PAGE_SIZE, type ClientsPage } from './clients'
import { COMPANIES_KEY, type CompaniesPage } from './companies'

/** The first page of records matching a search. */
const searchPath = (path: string, q: string) =>
  `/${path}?${new URLSearchParams({ page: '1', pageSize: '20', q }).toString()}`

/**
 * Spreadsheet imports, for clients or for companies (backend docs/pipeline-module.md
 * Part 7). The two work the same way; an ImportSubject says which API to call
 * and what to call the records, so the import screens serve both.
 */

/** One import batch. */
export interface ImportRecord {
  id: string
  name: string
  fileName: string
  rowCount: number
  createdCount: number
  skippedCount: number
  createdAt: string
}

/** One spreadsheet row, as sent. `website` is for companies only. */
export interface ImportRowInput {
  name: string
  /** Companies only: required there. */
  contactName?: string | null
  website?: string | null
  email: string | null
  phone: string | null
  customDetails: Record<string, string | number | boolean | null>
}

/** What one import chunk did. Duplicates are already on file (or repeated in the file) and aren't created again. */
export interface ImportChunkOutcome {
  created: number
  /** Invalid rows. */
  skipped: number
  duplicates: number
  /** The existing records those duplicates matched. */
  existingIds: string[]
}

/** A record as the selection search lists it. */
export interface ImportSearchItem {
  id: string
  name: string
  /** The second line: email, phone or website. */
  detail: string
}

interface ImportsSearchPage {
  items: ImportRecord[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
}

export const COMPANY_IMPORTS_KEY = ['company-imports'] as const

export interface ImportSubject {
  kind: PipelineKind
  /** "client" / "company". */
  one: string
  /** "clients" / "companies". */
  many: string
  /** Where duplicates already are: "in your directory" / "in Companies". */
  onFile: string
  /** The role's action keys for this directory. */
  access: { menu: string; import: string; delete: string; select: string }
  recordsKey: readonly string[]
  importsKey: readonly string[]
  /** Companies also map a website column. */
  hasWebsite: boolean
  /** Companies: a required Contact person column, and the phone is that person's ("Contact phone"). */
  hasContactPerson: boolean
  /** Clients need an email or phone on every row; companies a name and contact person (hasContactPerson). */
  needsContact: boolean
  importsQuery: () => ReturnType<typeof importsListQuery>
  importsSearchQuery: (q: string, session: number) => ReturnType<typeof importsSearchQueryFor>
  importIdsQuery: (importId: string) => ReturnType<typeof importIdsQueryFor>
  /** Records matching a search, for Select › search. */
  searchRecords: (q: string) => Promise<ImportSearchItem[]>
  searchRecordsKey: (q: string) => readonly unknown[]
  createImport: (input: { name: string; fileName: string; rowCount: number }) => Promise<ImportRecord>
  importChunk: (importId: string, rows: ImportRowInput[]) => Promise<ImportChunkOutcome>
  renameImport: (id: string, name: string) => Promise<ImportRecord>
  deleteImportChunk: (id: string, limit?: number) => Promise<{ deleted: number; remaining: number }>
  deleteImport: (id: string) => Promise<void>
}

/** Records removed per request when deleting a large import (the endpoint's maximum). */
export const IMPORT_DELETE_CHUNK = 500

const importsListQuery = (base: string, key: readonly string[]) =>
  queryOptions({
    queryKey: [...key, 'list'],
    queryFn: () => api<ImportRecord[]>(`/${base}`),
  })

/**
 * Imports that still have records, searched and paged on the server ("Load
 * more"). `session` restarts the list from page 1 on every opening.
 */
const importsSearchQueryFor = (
  base: string,
  key: readonly string[],
  withParam: string,
  q: string,
  session: number,
) =>
  infiniteQueryOptions({
    queryKey: [...key, 'search', q, session],
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({
        page: String(pageParam),
        pageSize: String(IMPORTS_SEARCH_PAGE_SIZE),
        [withParam]: 'true',
      })
      if (q) params.set('q', q)
      return api<ImportsSearchPage>(`/${base}/search?${params.toString()}`)
    },
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    staleTime: 0,
    gcTime: 0,
    placeholderData: keepPreviousData,
  })

/** Every record id from one import (cached briefly; imports rarely change). */
const importIdsQueryFor = (recordsPath: string, recordsKey: readonly string[], importId: string) =>
  queryOptions({
    queryKey: [...recordsKey, 'import-ids', importId],
    queryFn: () =>
      api<{ ids: string[] }>(`/${recordsPath}/ids?${new URLSearchParams({ importId }).toString()}`).then(
        (result) => result.ids,
      ),
    staleTime: 30_000,
  })

function importApi(base: string) {
  return {
    createImport: (input: { name: string; fileName: string; rowCount: number }) =>
      api<ImportRecord>(`/${base}`, { method: 'POST', body: JSON.stringify(input) }),
    renameImport: (id: string, name: string) =>
      api<ImportRecord>(`/${base}/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) }),
    deleteImport: (id: string) => api<void>(`/${base}/${id}`, { method: 'DELETE' }),
  }
}

export const CLIENT_IMPORTS: ImportSubject = {
  kind: 'client',
  one: 'client',
  many: 'clients',
  onFile: 'in your directory',
  access: { menu: 'clients', import: 'clients.import', delete: 'clients.delete', select: 'clients.select' },
  recordsKey: CLIENTS_KEY,
  importsKey: CLIENT_IMPORTS_KEY,
  hasWebsite: false,
  hasContactPerson: false,
  needsContact: true,
  importsQuery: () => importsListQuery('client-imports', CLIENT_IMPORTS_KEY),
  importsSearchQuery: (q, session) =>
    importsSearchQueryFor('client-imports', CLIENT_IMPORTS_KEY, 'withClients', q, session),
  importIdsQuery: (importId) => importIdsQueryFor('clients', CLIENTS_KEY, importId),
  searchRecords: async (q) =>
    (await api<ClientsPage>(searchPath('clients', q))).items.map((client) => ({
      id: client.id,
      name: client.name,
      detail: client.email ?? client.phone ?? 'No contact',
    })),
  searchRecordsKey: (q) => [...CLIENTS_KEY, 'select-search', q],
  ...importApi('client-imports'),
  importChunk: async (importId, rows) => {
    const result = await api<ImportChunkOutcome & { existingClientIds: string[] }>('/clients/import', {
      method: 'POST',
      body: JSON.stringify({ importId, clients: rows }),
    })
    return { ...result, existingIds: result.existingClientIds }
  },
  deleteImportChunk: (id, limit = IMPORT_DELETE_CHUNK) =>
    api(`/client-imports/${id}/clients?limit=${limit}`, { method: 'DELETE' }),
}

export const COMPANY_IMPORTS: ImportSubject = {
  kind: 'company',
  one: 'company',
  many: 'companies',
  onFile: 'in Companies',
  access: { menu: 'companies', import: 'companies.import', delete: 'companies.delete', select: 'companies.select' },
  recordsKey: COMPANIES_KEY,
  importsKey: COMPANY_IMPORTS_KEY,
  hasWebsite: true,
  hasContactPerson: true,
  needsContact: false,
  importsQuery: () => importsListQuery('company-imports', COMPANY_IMPORTS_KEY),
  importsSearchQuery: (q, session) =>
    importsSearchQueryFor('company-imports', COMPANY_IMPORTS_KEY, 'withCompanies', q, session),
  importIdsQuery: (importId) => importIdsQueryFor('companies', COMPANIES_KEY, importId),
  searchRecords: async (q) =>
    (await api<CompaniesPage>(searchPath('companies', q))).items.map((company) => ({
      id: company.id,
      name: company.name,
      detail: company.domain ?? company.email ?? company.phone ?? 'No contact details',
    })),
  searchRecordsKey: (q) => [...COMPANIES_KEY, 'select-search', q],
  ...importApi('company-imports'),
  importChunk: async (importId, rows) => {
    const result = await api<ImportChunkOutcome & { existingCompanyIds: string[] }>('/companies/import', {
      method: 'POST',
      body: JSON.stringify({ importId, companies: rows }),
    })
    return { ...result, existingIds: result.existingCompanyIds }
  },
  deleteImportChunk: (id, limit = IMPORT_DELETE_CHUNK) =>
    api(`/company-imports/${id}/companies?limit=${limit}`, { method: 'DELETE' }),
}

/** The import API for a pipeline type: Opportunities pipelines import companies. */
export const importSubject = (kind: PipelineKind | undefined) => (kind === 'company' ? COMPANY_IMPORTS : CLIENT_IMPORTS)
