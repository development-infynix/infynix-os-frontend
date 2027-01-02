import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Building2, FileText, Presentation, Search, User } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/Button'
import { FormError, FormField } from '@/components/FormField'
import { Loader } from '@/components/Loader'
import { Modal, ModalFooter } from '@/components/Modal'
import { ApiError } from '@/lib/api'
import { createProposal, proposalCustomersQuery, PROPOSALS_KEY, type ProposalCustomer, type ProposalKind } from '@/lib/proposals'
import { useDebouncedValue } from '@/lib/use-debounced-value'

const KINDS: { kind: ProposalKind; label: string; help: string; icon: typeof FileText }[] = [
  { kind: 'quote', label: 'Quote', help: 'Items and prices on one form', icon: FileText },
  { kind: 'proposal', label: 'Proposal', help: 'Designed pages with your pitch', icon: Presentation },
]

/** Starts a quote or proposal: which one, and who it's for. Opens it once it's made. */
export function NewDocumentDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onOpenChange={onOpenChange} busy={busy} title="New quote or proposal">
      <NewDocumentForm busy={busy} setBusy={setBusy} onClose={() => onOpenChange(false)} />
    </Modal>
  )
}

function NewDocumentForm({ busy, setBusy, onClose }: { busy: boolean; setBusy: (busy: boolean) => void; onClose: () => void }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [kind, setKind] = useState<ProposalKind>('quote')
  const [text, setText] = useState('')
  const [picked, setPicked] = useState<ProposalCustomer | null>(null)
  const [error, setError] = useState<string | null>(null)
  const customers = useQuery(proposalCustomersQuery(useDebouncedValue(text.trim(), 300)))

  async function create() {
    if (!picked) return setError('Choose who it’s for')
    setBusy(true)
    setError(null)
    try {
      const { id } = await createProposal({ kind, ...(picked.kind === 'client' ? { clientId: picked.id } : { companyId: picked.id }) })
      void queryClient.invalidateQueries({ queryKey: [...PROPOSALS_KEY, 'list'] })
      await navigate({ to: '/proposals/$id', params: { id } })
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status !== 500 ? cause.message : 'Couldn’t create it. Try again.')
      setBusy(false)
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void create()
      }}
    >
      <div className="flex flex-col gap-4 px-5 pt-4">
        <FormError message={error} />
        <div role="radiogroup" aria-label="Kind" className="grid grid-cols-2 gap-2">
          {KINDS.map(({ kind: value, label, help, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={kind === value}
              onClick={() => setKind(value)}
              className={`flex flex-col items-start rounded-lg p-3 text-left ${kind === value ? 'bg-secondary-soft shadow-[inset_0_0_0_1.5px_var(--secondary)]' : 'shadow-[inset_0_0_0_1px_var(--line-strong)] hover:bg-surface-hover'}`}
            >
              <Icon size={18} strokeWidth={1.9} aria-hidden className={kind === value ? 'text-secondary-text' : 'text-ink-3'} />
              <span className="mt-1.5 block font-medium text-ink">{label}</span>
              <span className="block text-caption text-ink-3">{help}</span>
            </button>
          ))}
        </div>
        <FormField label="Who it’s for" htmlFor="new-doc-customer">
          <div className="relative">
            <Search size={16} strokeWidth={2} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
            <input
              id="new-doc-customer"
              autoFocus
              autoComplete="off"
              placeholder="Name, email or phone"
              value={text}
              onChange={(event) => setText(event.target.value)}
              className="field-input pl-9"
            />
          </div>
          <div className="mt-2 h-52 overflow-y-auto overscroll-contain rounded-lg bg-canvas p-1 shadow-well">
            {customers.isPending ? (
              <div className="grid h-full place-items-center">
                <Loader label="Loading customers" />
              </div>
            ) : customers.isError ? (
              <div className="grid h-full place-items-center">
                <Button size="sm" onClick={() => void customers.refetch()}>
                  Couldn’t load. Try again
                </Button>
              </div>
            ) : !customers.data.length ? (
              <p className="grid h-full place-items-center px-4 text-center text-label text-ink-3">
                {text.trim() ? 'No one matches. Add them in Clients or Companies first.' : 'No clients or companies to choose from yet.'}
              </p>
            ) : (
              <div role="radiogroup" aria-label="Customers">
                {customers.data.map((customer) => {
                  const Icon = customer.kind === 'client' ? User : Building2
                  const on = picked?.id === customer.id
                  return (
                    <button
                      key={customer.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setPicked(customer)}
                      className={`flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left ${on ? 'bg-secondary-soft' : 'hover:bg-surface-hover'}`}
                    >
                      <Icon size={16} strokeWidth={1.9} aria-label={customer.kind === 'client' ? 'Client' : 'Company'} className={`shrink-0 ${on ? 'text-secondary-text' : 'text-ink-3'}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-ink">{customer.name}</span>
                        <span className="block truncate text-caption text-ink-3">
                          {[customer.contact, customer.email ?? customer.phone].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </FormField>
      </div>
      <ModalFooter>
        <Button onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={busy}>
          {busy ? 'Creating…' : `Create ${kind}`}
        </Button>
      </ModalFooter>
    </form>
  )
}
