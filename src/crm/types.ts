/** A column on the board. Stage order is the array order. */
export interface CrmStage {
  id: string
  name: string
  position: number
}

/** Who a pipeline's deals are for: clients (Deals) or companies (Opportunities). */
export type PipelineKind = 'client' | 'company'

export interface CrmPipeline {
  id: string
  name: string
  kind: PipelineKind
  position: number
  stages: CrmStage[]
  /** Statuses (and `reopen`) a deal's assignee may choose by hand; a missing key is on. */
  statusPermissions?: Partial<Record<DealStatusChoice, boolean>>
  /** A deal with no activity for this many days shows Stale; null = off. */
  staleDays?: number | null
}

/** A deal's stored status (backend docs/crm-statuses.md). */
export type DealStatus =
  | 'new'
  | 'active'
  | 'no_answer'
  | 'on_hold'
  | 'qualified'
  | 'won'
  | 'lost'
  | 'disqualified'
  | 'reopened'

/** What a card shows: the stored status, or while a follow-up is open, its state. */
export type DealStatusShown = DealStatus | 'followup' | 'missed' | 'to_approve' | 'stale'

/** What can be chosen by hand, and `reopen` for a closed deal. */
export type DealStatusChoice = 'active' | 'on_hold' | 'qualified' | 'won' | 'lost' | 'disqualified' | 'reopen'

/** One client's deal in a pipeline: what a kanban card shows. */
/** A card's active follow-up: its status (failed once its time has passed) and when it's due. */
export interface CrmDealFollowupBadge {
  status: 'follow_up' | 'failed' | 'request_cancelation' | 'completed'
  /** ISO timestamp. */
  dueAt: string
}

export interface CrmDeal {
  id: string
  /** `company` for an opportunity in a Companies pipeline. */
  kind: PipelineKind
  /** Set on client deals. */
  clientId: string | null
  /** Set on opportunities. */
  companyId: string | null
  pipelineId: string
  stageId: string
  position: number
  /** The client's name, or the company's for an opportunity (same for email, phone, details). */
  name: string
  phone: string | null
  email: string | null
  /** The company's website; null for client deals. */
  website: string | null
  /** The company's contact person (the phone is theirs); null for client deals. */
  contactName: string | null
  customDetails: Record<string, unknown>
  /** ISO timestamp. */
  addedAt: string
  /** The deal's owner; null when unassigned. */
  ownerId: string | null
  ownerName: string | null
  /** How the owner was assigned; null when unassigned. */
  assignmentSource: AssignmentRule | null
  /** The deal's active follow-up (at most one): highlights the card. Null when none. */
  followup?: CrmDealFollowupBadge | null
  /** Under the pipeline's payment rule: paid, due soon or due; null with no rule (backend docs/payments-module.md). */
  paymentStatus?: 'paid' | 'pending' | 'due' | null
  /** The stored status; while `followup` is set the card shows the follow-up's state instead. */
  status?: DealStatus
  /** Why it was lost, disqualified or reopened. */
  statusReason?: string | null
  /** No activity for the pipeline's Stale days (never for closed deals). */
  stale?: boolean
  /** Only on the single-deal fetch (the drawer): the latest remarks. */
  remarks?: string | null
  /** Only on the single-deal fetch: the deal this one was copied from, while it exists. */
  copiedFrom?: { dealId: string; pipelineId: string; pipelineName: string } | null
}

/** Where a deal was, as a history entry stored it (names as they were then). */
export interface CrmDealPlace {
  pipelineId: string
  pipelineName: string | null
  stageId: string
  stageName: string | null
}

export interface CrmDealPerson {
  id: string
  name: string | null
}

/** One line of a deal's history (backend docs/pipeline-module.md Part 5). */
export interface CrmDealLog {
  id: string
  action:
    | 'created'
    | 'stage_changed'
    | 'moved'
    | 'added_to_pipeline'
    | 'copied_from'
    | 'owner_changed'
    | 'remarks_updated'
    | 'client_edited'
    | 'company_edited'
    | 'followup_scheduled'
    | 'followup_rescheduled'
    | 'followup_edited'
    | 'followup_reassigned'
    | 'followup_completed'
    | 'followup_failed'
    | 'followup_failed_reason'
    | 'followup_cancelled'
    | 'followup_reopened'
    | 'followup_deleted'
    | 'followup_moved_away'
    | 'followup_moved_here'
    | 'followup_cancel_requested'
    | 'followup_cancel_declined'
    | 'followup_cancel_withdrawn'
    | 'followup_approved'
    | 'payment_recorded'
    | 'payment_voided'
    /** A status chosen by hand: `from`/`to` are statuses, with the reason. */
    | 'status_changed'
    /** Quotes and proposals on the deal (backend docs/proposals-module.md). */
    | 'proposal_created'
    | 'proposal_sent'
    | 'proposal_reopened'
    | 'proposal_accepted'
    | 'proposal_declined'
    /** Not stored: the server works it out from the rule (a payment not paid by its due date). */
    | 'payment_overdue'
  actorId: string | null
  actorName: string | null
  details: {
    automatic?: boolean
    backfilled?: boolean
    /** A place, a person, or (on `followup_rescheduled`) the old time as an ISO string. */
    from?: CrmDealPlace | CrmDealPerson | string | null
    to?: CrmDealPlace | CrmDealPerson | null
    owner?: CrmDealPerson | null
    ownerFrom?: CrmDealPerson | null
    rule?: AssignmentRule | null
    source?: AssignmentRule | 'access_removed' | null
    /** On `created`: where the deal came from, and the import's name for imports. */
    origin?: 'form' | 'clients' | 'companies' | 'import' | null
    importName?: string | null
    previous?: string | null
    cleared?: boolean
    changes?: {
      name?: { from: string | null; to: string | null }
      contactName?: { from: string | null; to: string | null }
      email?: { from: string | null; to: string | null }
      phone?: { from: string | null; to: string | null }
      website?: { from: string | null; to: string | null }
      details?: boolean
    }
    /* ---- Quote and proposal entries: also `title` and `amount` ---- */
    proposalKind?: 'quote' | 'proposal'
    code?: string
    versionNo?: number
    /* ---- Follow-up entries (docs/pipeline-module.md Part 6 F10) ---- */
    eventId?: string
    title?: string
    /** The follow-up time, ISO. */
    dueAt?: string
    assignee?: CrmDealPerson | null
    notes?: string | null
    remarks?: string | null
    reason?: string | null
    /** On follow-up entries: 'no_answer' when the assignee reported no one answered. */
    outcome?: 'no_answer' | null
    /** On `followup_edited`: which of title / notes changed. */
    fields?: string[]
    /** On `followup_moved_away` / `followup_moved_here`: the other deal's client. */
    toClient?: string | null
    fromClient?: string | null
    /* ---- Payment entries (backend docs/payments-module.md) ---- */
    paymentId?: string
    amount?: string
    method?: string
    cycleNo?: number | null
    cycleCount?: number | null
    reference?: string | null
    paidOn?: string
    /** On `moved`: the payment rule the deal left (and how many of its payments were made) and the one it came under. */
    paymentRuleFrom?: { id: string; title: string; cycleCount: number; paid: number } | null
    paymentRuleTo?: { id: string; title: string; cycleCount: number } | null
    /** On `payment_overdue`: the due date it missed. */
    dueOn?: string
  }
  /** ISO timestamp. */
  createdAt: string
}

export interface CrmDealHistoryPage {
  items: CrmDealLog[]
  nextCursor: string | null
}

/** How a pipeline picks owners for new deals, and how a deal's owner was assigned. */
export type AssignmentRule = 'creator' | 'manual' | 'round_robin' | 'single_user'

/** The board's state: deal cards per stage id, top to bottom. */
export type BoardColumns = Record<string, CrmDeal[]>
