import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query'
import type { PipelineKind } from '@/crm/types'
import { api, apiDownload } from './api'
import { CRM_KEY } from './crm'

/**
 * Payments (backend docs/payments-plan.md): a pipeline's payment rule
 * (Pipeline › Actions › Payment actions), the payments recorded on a deal,
 * and the ledger on the Payments page.
 */

export const PAYMENT_METHODS = ['upi', 'bank_transfer', 'cash', 'card', 'net_banking'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]
export type PaymentRuleMethod = PaymentMethod | 'any'
export type PaymentRuleAnchor = 'pipeline' | 'deal_joined'
/** Under the pipeline's rule: computed when read, never stored. */
export type PaymentStatus = 'paid' | 'pending' | 'due'

export const METHOD_LABEL: Record<PaymentRuleMethod, string> = {
  any: 'Any method',
  upi: 'UPI',
  bank_transfer: 'Bank transfer',
  cash: 'Cash',
  card: 'Card',
  net_banking: 'Net banking',
}

export const STATUS_LABEL: Record<PaymentStatus, string> = {
  paid: 'Paid',
  pending: 'Due soon',
  due: 'Payment due',
}

export interface PaymentRule {
  id: string
  pipelineId: string
  title: string
  /** Decimal string, e.g. "5000.00". */
  amount: string
  method: PaymentRuleMethod
  /** 1 = one-time. */
  cycleCount: number
  cycleDays: number
  anchor: PaymentRuleAnchor
  /** YYYY-MM-DD. */
  startDate: string
  status: 'active' | 'archived'
  remarks: string | null
  createdBy: string | null
  createdByName: string | null
  createdAt: string
  /** When the rule was ended (archived), and by whom. */
  archivedAt: string | null
  archivedByName: string | null
}

export interface PaymentRuleSummary extends PaymentRule {
  pipelineName: string
  pipelineKind: PipelineKind
  paymentCount: number
  totalReceived: string
}

export interface Payment {
  id: string
  dealId: string | null
  clientId: string | null
  companyId: string | null
  pipelineId: string | null
  pipelineName: string | null
  /** The client's or company's name when it was recorded. */
  subjectName: string
  ruleId: string | null
  cycleNo: number | null
  cycleCount: number | null
  title: string
  amount: string
  method: PaymentMethod
  reference: string | null
  /** YYYY-MM-DD. */
  paidOn: string
  remarks: string | null
  recordedBy: string | null
  recordedByName: string | null
  createdAt: string
  voidedAt: string | null
  voidedByName: string | null
  voidReason: string | null
}

export interface PaymentCycle {
  cycleNo: number
  dueDate: string
  paymentId: string | null
}

export interface DealPayments {
  rule: PaymentRule | null
  status: PaymentStatus | null
  /** Today in the company timezone (YYYY-MM-DD). */
  today: string
  /** This page of the rule's cycles (CYCLE_PAGE_SIZE a page). */
  cycles: PaymentCycle[]
  cyclePage: number
  cyclePages: number
  /** Cycles paid, across all pages. */
  paidCount: number
  nextCycleNo: number | null
  payments: Payment[]
  totalReceived: string
}

export interface PaymentLedgerPage {
  items: Payment[]
  total: number
  /** Exact sum of the filtered payments, voided ones left out. */
  totalAmount: string
  page: number
  pageSize: number
}

export interface LedgerFilters {
  pipelineId?: string
  method?: PaymentMethod
  recordedBy?: string
  from?: string
  to?: string
  q?: string
}

export interface SaveRuleInput {
  title: string
  amount: number
  method: PaymentRuleMethod
  cycleCount: number
  cycleDays: number
  startDate: string
  remarks?: string
}

export interface RecordPaymentInput {
  cycleNo?: number
  title?: string
  amount?: number
  method?: PaymentMethod
  reference?: string
  paidOn?: string
  remarks?: string
}

/** Every Payments query starts with this key. */
export const PAYMENTS_KEY = ['payments'] as const

export const pipelineRuleKey = (pipelineId: string) => [...PAYMENTS_KEY, 'rule', pipelineId] as const
export const dealPaymentsKey = (dealId: string) => [...PAYMENTS_KEY, 'deal', dealId] as const

export const pipelineRuleQuery = (pipelineId: string) =>
  queryOptions({
    queryKey: pipelineRuleKey(pipelineId),
    queryFn: async () => (await api<{ rule: PaymentRule | null }>(`/crm/pipelines/${pipelineId}/payment-rule`)).rule,
    enabled: Boolean(pipelineId),
  })

export type PaymentRuleLogAction = 'created' | 'edited' | 'replaced' | 'removed'

/** The terms a rule-history entry carries (amount as a 2-decimal string). */
export interface PaymentRuleTerms {
  title: string
  amount: string
  method: PaymentRuleMethod
  cycleCount: number
  cycleDays: number
  startDate: string
  remarks: string | null
}

export interface PaymentRuleLog {
  id: string
  action: PaymentRuleLogAction
  ruleId: string | null
  actorId: string | null
  actorName: string | null
  details: {
    title?: string
    terms?: PaymentRuleTerms
    changes?: Partial<{ [K in keyof PaymentRuleTerms]: { from: PaymentRuleTerms[K]; to: PaymentRuleTerms[K] } }>
  }
  createdAt: string
}

/** Payment actions › History: the pipeline's rule created, edited, replaced and removed (newest first). */
export const paymentRuleHistoryQuery = (pipelineId: string) =>
  infiniteQueryOptions({
    queryKey: [...PAYMENTS_KEY, 'rule-history', pipelineId],
    queryFn: ({ pageParam }) =>
      api<{ items: PaymentRuleLog[]; nextCursor: string | null }>(
        `/crm/pipelines/${pipelineId}/payment-rule/history${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ''}`,
      ),
    initialPageParam: '',
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: Boolean(pipelineId),
  })

/** One rule's own history (the rule details drawer on Payments › Rules). */
export const ruleHistoryQuery = (ruleId: string) =>
  infiniteQueryOptions({
    queryKey: [...PAYMENTS_KEY, 'rule', ruleId, 'history'],
    queryFn: ({ pageParam }) =>
      api<{ items: PaymentRuleLog[]; nextCursor: string | null }>(
        `/payments/rules/${ruleId}/history${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ''}`,
      ),
    initialPageParam: '',
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: Boolean(ruleId),
  })

/** Saves every payment under a rule (voided too) as a CSV file. */
export const downloadRulePayments = (ruleId: string, title: string) =>
  apiDownload(
    `/payments/rules/${ruleId}/payments.csv`,
    `payments-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'rule'}.csv`,
  )

/** Cycles per page in Record payment; the server pages them (backend CYCLE_PAGE_SIZE). */
export const CYCLE_PAGE_SIZE = 6

/** A deal's rule, a page of its cycles and its payments. No page: the server opens on the first unpaid cycle's. */
export const dealPaymentsQuery = (dealId: string, cyclePage?: number) =>
  queryOptions({
    queryKey: [...dealPaymentsKey(dealId), cyclePage ?? 'current'],
    queryFn: () =>
      api<DealPayments>(`/crm/deals/${dealId}/payments${cyclePage ? `?cyclePage=${cyclePage}` : ''}`),
    enabled: Boolean(dealId),
    placeholderData: keepPreviousData,
    staleTime: 0,
  })

export const PAYMENTS_PAGE_SIZE = 25

export const paymentLedgerQuery = (filters: LedgerFilters, page: number) => {
  const params = new URLSearchParams({ page: String(page), pageSize: String(PAYMENTS_PAGE_SIZE) })
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value)
  return queryOptions({
    queryKey: [...PAYMENTS_KEY, 'ledger', filters, page],
    queryFn: () => api<PaymentLedgerPage>(`/payments?${params}`),
    placeholderData: keepPreviousData,
  })
}

export const paymentQuery = (paymentId: string) =>
  queryOptions({
    queryKey: [...PAYMENTS_KEY, 'payment', paymentId],
    queryFn: () => api<Payment>(`/payments/${paymentId}`),
    enabled: Boolean(paymentId),
  })

export const paymentRulesQuery = (status: 'active' | 'archived') =>
  queryOptions({
    queryKey: [...PAYMENTS_KEY, 'rules', status],
    queryFn: async () => (await api<{ items: PaymentRuleSummary[] }>(`/payments/rules?status=${status}`)).items,
  })

/** People who recorded payments, matched by name on the server (the filter's search). */
export const paymentRecordersQuery = (q = '') =>
  queryOptions({
    queryKey: [...PAYMENTS_KEY, 'recorders', q],
    queryFn: async () =>
      (await api<{ items: { id: string; fullName: string }[] }>(`/payments/recorders?q=${encodeURIComponent(q)}`)).items,
    placeholderData: keepPreviousData,
  })

/** Pipelines this person can open, matched by name on the server (the filter's search). */
export const paymentPipelinesQuery = (q = '') =>
  queryOptions({
    queryKey: [...PAYMENTS_KEY, 'pipelines', q],
    queryFn: async () =>
      (await api<{ items: { id: string; name: string }[] }>(`/payments/pipelines?q=${encodeURIComponent(q)}`)).items,
    placeholderData: keepPreviousData,
  })

export const savePaymentRule = (pipelineId: string, input: SaveRuleInput) =>
  api<PaymentRule>(`/crm/pipelines/${pipelineId}/payment-rule`, { method: 'PUT', body: JSON.stringify(input) })

export const archivePaymentRule = (pipelineId: string) =>
  api<void>(`/crm/pipelines/${pipelineId}/payment-rule`, { method: 'DELETE' })

export const recordPayment = (dealId: string, input: RecordPaymentInput) =>
  api<{ id: string }>(`/crm/deals/${dealId}/payments`, { method: 'POST', body: JSON.stringify(input) })

export const voidPayment = (paymentId: string, reason: string) =>
  api<void>(`/payments/${paymentId}/void`, { method: 'POST', body: JSON.stringify({ reason }) })

/** What to refresh after a payment or rule changes: payments, and the board's badges. */
export const PAYMENT_AFFECTED_KEYS = [PAYMENTS_KEY, CRM_KEY] as const

/* ── Formatting ───────────────────────────────────────────────────────── */

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 })

/** ₹5,000 or ₹1,200.50. */
export const formatMoney = (amount: string | number) => {
  const value = Number(amount)
  return Number.isInteger(value) ? rupees.format(value).replace(/\.00$/, '') : rupees.format(value)
}

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/** A YYYY-MM-DD calendar date as "28 Dec 2026" (no timezone shift). */
export const formatDay = (day: string) => dateFormat.format(new Date(`${day}T00:00:00Z`))

/** YYYY-MM-DD plus whole days. */
export const addDays = (day: string, days: number) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** "One-time" or "Every 30 days × 6". */
export const describeSchedule = (rule: Pick<PaymentRule, 'cycleCount' | 'cycleDays'>) =>
  rule.cycleCount === 1 ? 'One-time' : `Every ${rule.cycleDays} day${rule.cycleDays === 1 ? '' : 's'} × ${rule.cycleCount}`
