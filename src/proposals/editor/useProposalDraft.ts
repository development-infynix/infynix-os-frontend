import { useBlocker } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '@/lib/api'
import { gstinProblem } from '@/lib/gstin'
import { saveProposal, type Proposal, type ProposalDraft } from '@/lib/proposals'

export type SaveState =
  | { status: 'saved' | 'saving' | 'waiting' }
  /** `conflict`: it was changed or sent somewhere else, so this copy can't be saved any more. */
  | { status: 'error' | 'conflict' | 'invalid'; message: string }

const SAVE_DELAY_MS = 800
/** Typing in one field within this time is one undo step. */
const SAME_STEP_MS = 1000
const MAX_STEPS = 100

export const draftOf = (p: Proposal): ProposalDraft => ({
  title: p.title,
  buyer: p.document.buyer,
  validUntil: p.document.validUntil,
  items: p.document.items,
  notes: p.document.notes,
  terms: p.document.terms,
  sealId: p.sealId,
  signatureId: p.signatureId,
  pages: p.document.pages,
  design: p.document.design,
})

/** What the server would refuse while someone is still typing: saving waits until it's fixed. */
export function draftProblem(draft: ProposalDraft): string | null {
  if (!draft.title.trim()) return 'Give it a title'
  if (!draft.buyer.name.trim()) return 'Enter the customer’s name'
  if (draft.buyer.gstin.trim()) return gstinProblem(draft.buyer.gstin, draft.buyer.stateCode)
  return null
}

/**
 * The editor's copy of a draft: undo and redo, and saving by itself shortly
 * after the last change. Saves go one at a time, each from the revision the
 * last one returned, so two windows never overwrite each other. Leaving the
 * page saves first.
 */
export function useProposalDraft(proposal: Proposal, onSaved: (draft: ProposalDraft, revision: number) => void) {
  const [draft, setDraft] = useState(() => draftOf(proposal))
  const [steps, setSteps] = useState<{ past: ProposalDraft[]; future: ProposalDraft[] }>({ past: [], future: [] })
  const [state, setState] = useState<SaveState>({ status: 'saved' })
  const latest = useRef(draft)
  const saved = useRef(draft)
  const revision = useRef(proposal.revision)
  const running = useRef<Promise<boolean> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const conflicted = useRef(false)
  const step = useRef<{ tag: string; at: number }>({ tag: '', at: 0 })
  const notify = useRef(onSaved)
  useEffect(() => {
    notify.current = onSaved
  })

  /** Saves until nothing is left to save; false when it couldn't. */
  const flush = useCallback((): Promise<boolean> => {
    clearTimeout(timer.current)
    if (running.current) return running.current
    const run = async () => {
      while (saved.current !== latest.current) {
        if (conflicted.current) return false
        const body = latest.current
        const problem = draftProblem(body)
        if (problem) {
          setState({ status: 'invalid', message: problem })
          return false
        }
        setState({ status: 'saving' })
        try {
          const result = await saveProposal(proposal.id, { ...body, revision: revision.current })
          revision.current = result.revision
          saved.current = body
          notify.current(body, result.revision)
        } catch (error) {
          conflicted.current = error instanceof ApiError && error.status === 409
          setState({
            status: conflicted.current ? 'conflict' : 'error',
            message: error instanceof ApiError && error.status !== 500 ? error.message : 'Couldn’t save.',
          })
          return false
        }
      }
      setState({ status: 'saved' })
      return true
    }
    running.current = run().finally(() => {
      running.current = null
    })
    return running.current
  }, [proposal.id])

  const apply = useCallback(
    (next: ProposalDraft) => {
      latest.current = next
      setDraft(next)
      if (conflicted.current) return
      setState({ status: 'waiting' })
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS)
    },
    [flush],
  )

  /** Changes the draft. Quick changes with the same `tag` (typing in one field) undo together. */
  const update = useCallback(
    (change: (draft: ProposalDraft) => ProposalDraft, tag = '') => {
      const before = latest.current
      const next = change(before)
      if (next === before) return
      const now = Date.now()
      const same = tag !== '' && step.current.tag === tag && now - step.current.at < SAME_STEP_MS
      step.current = { tag, at: now }
      setSteps((s) => ({ past: same ? s.past : [...s.past.slice(-MAX_STEPS + 1), before], future: [] }))
      apply(next)
    },
    [apply],
  )

  function undo() {
    const previous = steps.past.at(-1)
    if (!previous) return
    step.current = { tag: '', at: 0 }
    setSteps({ past: steps.past.slice(0, -1), future: [latest.current, ...steps.future] })
    apply(previous)
  }
  function redo() {
    const [next, ...rest] = steps.future
    if (!next) return
    step.current = { tag: '', at: 0 }
    setSteps({ past: [...steps.past, latest.current], future: rest })
    apply(next)
  }

  useEffect(() => () => clearTimeout(timer.current), [])
  useBlocker({
    shouldBlockFn: async () =>
      saved.current !== latest.current &&
      !(await flush()) &&
      !window.confirm('Your last changes aren’t saved. Leave without them?'),
    enableBeforeUnload: () => saved.current !== latest.current,
  })

  return {
    draft,
    update,
    undo: steps.past.length ? undo : null,
    redo: steps.future.length ? redo : null,
    state,
    flush,
    currentRevision: () => revision.current,
  }
}
export type DraftEditor = ReturnType<typeof useProposalDraft>
export type UpdateDraft = DraftEditor['update']
