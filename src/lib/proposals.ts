import { keepPreviousData, queryOptions } from '@tanstack/react-query'
import type { DocumentTotals, PricedItem, TaxMode } from '@/proposals/pricing'
import { api, apiUpload } from './api'

/** Quotes and proposals (backend docs/proposals-module.md). */
export type ProposalKind = 'quote' | 'proposal'
export type ProposalStatus = 'draft' | 'sent' | 'accepted' | 'declined'
/** `expired`: sent, and past its valid-until date. Worked out by the server when read. */
export type ShownProposalStatus = ProposalStatus | 'expired'

export const KIND_LABEL: Record<ProposalKind, string> = { quote: 'Quote', proposal: 'Proposal' }

export interface ProposalSummary {
  id: string
  kind: ProposalKind
  code: string
  title: string
  status: ShownProposalStatus
  buyerName: string
  valueTotal: string
  valueRecurring: string
  ownerId: string | null
  ownerName: string | null
  validUntil: string | null
  createdAt: string
  updatedAt: string
  archivedAt: string | null
}

export interface ProposalItem extends PricedItem {
  id: string
  name: string
  description: string
  /** Joins the item to price boxes and pricing tables in a proposal; blank = no group. */
  group: string
}

export interface ProposalBuyer {
  name: string
  contact: string
  email: string
  phone: string
  address: string
  gstin: string
  stateCode: string
}

export interface TitledText {
  title: string
  desc: string
}

/** Every block type with its fields. Mirrors the backend's `document.schema.ts`. */
export interface BlockData {
  hero: { eyebrow: string; heading: string; accent: string; subheading: string }
  richText: { text: string }
  bulletList: { title: string; items: string[]; columns: 1 | 2 }
  cardGrid: { title: string; items: TitledText[]; columns: 2 | 3 }
  steps: { title: string; items: TitledText[] }
  keyValueTable: { title: string; rows: { label: string; value: string }[] }
  callout: { text: string }
  priceBox: { label: string; note: string; group: string }
  pricingTable: { title: string; groups: string[]; note: string }
  bankDetails: { title: string; accountName: string; accountNumber: string; ifsc: string; bank: string; upi: string }
  image: { key: string | null; caption: string; heightMm: number; fit: 'cover' | 'contain' }
  divider: { spacingMm: number; line: boolean }
  closingStatement: { line1: string; line2: string }
}
export type BlockType = keyof BlockData
export type ProposalBlock = { [T in BlockType]: { id: string; type: T; hidden: boolean; data: BlockData[T] } }[BlockType]

export interface ProposalPage {
  id: string
  title: string
  hidden: boolean
  blocks: ProposalBlock[]
}

export interface ProposalDesign {
  accent: string
  cover: boolean
  tagline: string
  coverKey: string | null
}

export interface PrintedImage {
  title: string
  url: string
}

/** A document ready to draw: a draft as it stands, or a version exactly as it was sent. */
export interface ProposalDocument {
  code: string
  kind: ProposalKind
  title: string
  issuedOn: string
  validUntil: string | null
  buyer: ProposalBuyer
  items: ProposalItem[]
  pages: ProposalPage[]
  design: ProposalDesign
  notes: string
  terms: string
  taxMode: TaxMode
  totals: DocumentTotals
  brand: {
    name: string
    gstin: string | null
    address: string | null
    pinCode: string | null
    stateCode: string
    stateName: string
    logoUrl: string | null
  }
  seal: PrintedImage | null
  signature: PrintedImage | null
  /** Short-lived links to the uploaded images, by file key. */
  files: Record<string, string>
}

export interface ProposalLog {
  id: string
  action:
    | 'created'
    | 'duplicated'
    | 'edited'
    | 'sent'
    | 'reopened'
    | 'accepted'
    | 'declined'
    | 'assigned'
    | 'archived'
    | 'restored'
  actorName: string | null
  details: { versionNo?: number; total?: string; from?: string; to?: string }
  createdAt: string
}

export interface ImageChoice {
  id: string
  title: string
  url: string
}

export interface Proposal {
  id: string
  kind: ProposalKind
  code: string
  title: string
  status: ShownProposalStatus
  /** Goes up on every change; a save made from an older one is refused. */
  revision: number
  /** The last version sent; 0 = never sent. */
  versionNo: number
  clientId: string | null
  companyId: string | null
  deal: { id: string; pipelineName: string | null } | null
  owner: { id: string; fullName: string } | null
  createdByName: string | null
  createdAt: string
  updatedAt: string
  sentAt: string | null
  decidedAt: string | null
  archivedAt: string | null
  sealId: string | null
  signatureId: string | null
  document: ProposalDocument
  /** To choose from while it's a draft (Organisation › Seals and signatures). */
  seals: ImageChoice[]
  signatures: ImageChoice[]
  logs: ProposalLog[]
}

/** What the editor changes, saved whole. */
export interface ProposalDraft {
  title: string
  buyer: ProposalBuyer
  validUntil: string | null
  items: ProposalItem[]
  notes: string
  terms: string
  sealId: string | null
  signatureId: string | null
  pages: ProposalPage[]
  design: ProposalDesign
}

export interface ProposalCustomer {
  id: string
  kind: 'client' | 'company'
  name: string
  contact: string | null
  email: string | null
  phone: string | null
}

export type ProposalListStatus = ShownProposalStatus | 'archived'

export interface ProposalFilters {
  status?: ProposalListStatus
  kind?: ProposalKind
  q?: string
}

export const PROPOSALS_KEY = ['proposals'] as const
export const PROPOSALS_PAGE_SIZE = 25

export const proposalsQuery = (filters: ProposalFilters, page: number) =>
  queryOptions({
    queryKey: [...PROPOSALS_KEY, 'list', filters, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PROPOSALS_PAGE_SIZE) })
      for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value)
      return api<{ items: ProposalSummary[]; total: number; totalValue: string }>(`/proposals?${params.toString()}`)
    },
    placeholderData: keepPreviousData,
  })

export const proposalKey = (id: string) => [...PROPOSALS_KEY, 'one', id] as const

export const proposalQuery = (id: string) =>
  queryOptions({
    queryKey: proposalKey(id),
    queryFn: () => api<Proposal>(`/proposals/${id}`),
    retry: false,
  })

export const proposalVersionQuery = (id: string, versionNo: number) =>
  queryOptions({
    queryKey: [...PROPOSALS_KEY, 'version', id, versionNo],
    queryFn: () => api<ProposalDocument>(`/proposals/${id}/versions/${versionNo}`),
  })

export const dealProposalsQuery = (dealId: string) =>
  queryOptions({
    queryKey: [...PROPOSALS_KEY, 'deal', dealId],
    queryFn: async () => (await api<{ items: ProposalSummary[] }>(`/crm/deals/${dealId}/proposals`)).items,
  })

export const proposalCustomersQuery = (q: string) =>
  queryOptions({
    queryKey: [...PROPOSALS_KEY, 'customers', q],
    queryFn: async () =>
      (await api<{ items: ProposalCustomer[] }>(`/proposals/customers${q ? `?q=${encodeURIComponent(q)}` : ''}`)).items,
    placeholderData: keepPreviousData,
  })

export const proposalPeopleQuery = () =>
  queryOptions({
    queryKey: [...PROPOSALS_KEY, 'people'],
    queryFn: async () => (await api<{ items: { id: string; fullName: string }[] }>('/proposals/people')).items,
  })

const send = <T>(path: string, method: string, body?: unknown) =>
  api<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) })

/** For a client, a company, or a deal (its customer is used): exactly one. */
export const createProposal = (input: { kind: ProposalKind; clientId?: string; companyId?: string; dealId?: string }) =>
  send<{ id: string }>('/proposals', 'POST', input)

export const saveProposal = (id: string, input: ProposalDraft & { revision: number }) =>
  send<{ revision: number; updatedAt: string }>(`/proposals/${id}`, 'PUT', input)

export const setProposalStatus = (id: string, status: ProposalStatus, revision: number) =>
  send<Proposal>(`/proposals/${id}/status`, 'POST', { status, revision })

export const duplicateProposal = (id: string) => send<{ id: string }>(`/proposals/${id}/duplicate`, 'POST')

export const archiveProposal = (id: string, archived: boolean) =>
  send<Proposal>(`/proposals/${id}/archive`, 'PATCH', { archived })

export const assignProposal = (id: string, ownerId: string) =>
  send<Proposal>(`/proposals/${id}/owner`, 'PATCH', { ownerId })

export const deleteProposal = (id: string) => send<void>(`/proposals/${id}`, 'DELETE')

/** Cover and page images: PNG, JPEG or WebP, at most 4 MB. */
export const PROPOSAL_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']
export const MAX_PROPOSAL_IMAGE_BYTES = 4 * 1024 * 1024
export const uploadProposalImage = (file: File) => apiUpload<{ key: string; url: string }>('/proposals/images', file)
