import { useQueryClient } from '@tanstack/react-query'
import { ExternalLink, Pencil, Trash2, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { AlertDialog } from '@/components/Alert'
import { Button } from '@/components/Button'
import { Detail, Muted, Panel } from '@/components/DetailPanel'
import { FormError } from '@/components/FormField'
import { ApiError } from '@/lib/api'
import { hasAccess } from '@/lib/access'
import { useSession } from '@/lib/auth'
import { INDIAN_STATES } from '@/lib/organisation'
import { detailsToRows } from '@/lib/clients'
import { CRM_KEY } from '@/lib/crm'
import {
  COMPANIES_KEY,
  removeCompany,
  updateCompany,
  websiteHref,
  websiteLabel,
  type Company,
} from '@/lib/companies'
import { showDetailValue } from '@/lib/detail-value'
import { COMPANY_IMPORTS_KEY } from '@/lib/imports'
import {
  CompanyFields,
  companyInput,
  emptyCompanyDraft,
  validateCompany,
  type CompanyDraft,
  type CompanyFieldErrors,
} from './CompanyFields'

interface CompanyDetailsDrawerProps {
  /** The company to show; `null` closes the drawer. */
  company: Company | null
  onClose: () => void
}

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

/** A company in a right-side sheet: its details and custom details, with Edit and Delete below. */
export function CompanyDetailsDrawer({ company, onClose }: CompanyDetailsDrawerProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<CompanyFieldErrors>({})
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [draft, setDraft] = useState<CompanyDraft>(emptyCompanyDraft)
  // Delete/edit companies: both the Edit and Delete buttons.
  const canDelete = hasAccess(useSession(), 'companies.delete')

  const open = !!company
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      dialog.focus()
    } else if (!open && dialog.open) dialog.close()
  }, [open])

  function close() {
    if (saving) return
    setEditing(false)
    setError(null)
    setFieldErrors({})
    onClose()
  }

  function startEditing() {
    if (!company) return
    setDraft({
      name: company.name,
      contactName: company.contactName,
      website: company.website ?? '',
      email: company.email ?? '',
      phone: company.phone ?? '',
      gstin: company.gstin ?? '',
      stateCode: company.stateCode ?? '',
      details: detailsToRows(company.customDetails),
    })
    setError(null)
    setFieldErrors({})
    setEditing(true)
  }

  async function save() {
    if (!company) return
    const next = validateCompany(draft)
    setFieldErrors(next)
    if (Object.keys(next).length) return
    setSaving(true)
    setError(null)
    try {
      // Blank optional fields go as '' so the server clears them.
      const input = companyInput(draft)
      await updateCompany(company.id, {
        ...input,
        website: input.website ?? '',
        email: input.email ?? '',
        phone: input.phone ?? '',
      })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: COMPANIES_KEY }),
        // Opportunity cards show the company's name and contacts.
        queryClient.invalidateQueries({ queryKey: CRM_KEY }),
      ])
      setEditing(false)
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status !== 500 ? cause.message : 'Couldn’t save. Try again.')
    } finally {
      setSaving(false)
    }
  }

  const entries = company ? Object.entries(company.customDetails) : []

  return (
    <>
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        onCancel={(event) => {
          if (event.target !== event.currentTarget) return
          event.preventDefault()
          close()
        }}
        onKeyDown={(event) => event.key === 'Escape' && event.stopPropagation()}
        onClick={(event) => event.target === event.currentTarget && close()}
        tabIndex={-1}
        className="app-drawer w-full max-w-sheet border-0 bg-surface p-0 text-ink shadow-dialog outline-none"
      >
        {company && (
          <div className="flex h-full flex-col">
            <div className="flex items-center gap-2 border-b border-line px-4 py-3.5">
              <h2 id={titleId} className="min-w-0 flex-1 truncate text-title font-semibold tracking-title">
                {company.name}
              </h2>
              <button
                type="button"
                onClick={close}
                aria-label="Close"
                className="grid size-9 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface-hover hover:text-ink"
              >
                <X size={18} strokeWidth={1.9} />
              </button>
            </div>

            {editing ? (
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault()
                  void save()
                }}
                className="flex min-h-0 flex-1 flex-col"
              >
                <div className="flex flex-1 flex-col gap-4 overflow-y-auto bg-canvas px-5 py-5">
                  <FormError message={error} />
                  <CompanyFields
                    idPrefix="edit-company"
                    draft={draft}
                    onChange={setDraft}
                    errors={fieldErrors}
                    disabled={saving}
                    excludeId={company.id}
                    autoFocus
                  />
                </div>
                <div className="flex justify-end gap-2 border-t border-line bg-canvas/60 px-5 py-3.5">
                  <Button variant="secondary" onClick={() => setEditing(false)} disabled={saving}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" loading={saving}>
                    {saving ? 'Saving…' : 'Save changes'}
                  </Button>
                </div>
              </form>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex-1 overflow-y-auto bg-canvas px-4 py-4">
                  <Panel title="Company">
                    <Detail label="Name">{company.name}</Detail>
                    <Detail label="Contact person">{company.contactName}</Detail>
                    <Detail label="Contact phone">
                      {company.phone ? <span>{company.phone}</span> : <Muted>Not provided</Muted>}
                    </Detail>
                    <Detail label="Website">
                      {company.website ? (
                        <a
                          href={websiteHref(company.website)}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex items-center gap-1 break-all text-secondary-text hover:underline"
                        >
                          {websiteLabel(company)}
                          <ExternalLink size={13} strokeWidth={2} aria-hidden />
                        </a>
                      ) : (
                        <Muted>Not provided</Muted>
                      )}
                    </Detail>
                    <Detail label="Email">
                      {company.email ? <span className="break-all">{company.email}</span> : <Muted>Not provided</Muted>}
                    </Detail>
                    <Detail label="GSTIN">{company.gstin ?? <Muted>Not provided</Muted>}</Detail>
                    <Detail label="State">
                      {INDIAN_STATES.find((state) => state.code === company.stateCode)?.name ?? <Muted>Not provided</Muted>}
                    </Detail>
                    <Detail label="Added">
                      <span className="tabular-nums">{dateFormat.format(new Date(company.createdAt))}</span>
                    </Detail>
                    <Detail label="Updated">
                      <span className="tabular-nums">{dateFormat.format(new Date(company.updatedAt))}</span>
                    </Detail>
                  </Panel>
                  <Panel title="Custom details" className="mt-4">
                    {entries.length ? (
                      entries.map(([key, value]) => (
                        <Detail key={key} label={key}>
                          {showDetailValue(value)}
                        </Detail>
                      ))
                    ) : (
                      <p className="px-3.5 py-4 text-label text-ink-3">
                        {canDelete ? 'No custom details yet. Edit to add some.' : 'No custom details yet.'}
                      </p>
                    )}
                  </Panel>
                </div>
                {canDelete && (
                  <div className="flex items-center gap-2 border-t border-line bg-canvas/60 px-5 py-3.5">
                    <Button variant="primary" onClick={startEditing} className="ml-auto">
                      <Pencil size={15} strokeWidth={2} aria-hidden />
                      Edit
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => setConfirmDelete(true)}
                      aria-label={`Delete ${company.name}`}
                      title="Delete company"
                      className="w-9 px-0! text-danger"
                    >
                      <Trash2 size={16} strokeWidth={2} className="shrink-0" aria-hidden />
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </dialog>

      <AlertDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        tone="danger"
        icon={null}
        width="compact"
        title={`Delete ${company?.name ?? 'this company'}?`}
        description="This removes the company, along with its opportunities in every pipeline. This can’t be undone."
        confirmLabel="Delete"
        pendingLabel="Deleting…"
        onConfirm={async () => {
          if (!company) return
          await removeCompany(company.id)
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: COMPANIES_KEY }),
            queryClient.invalidateQueries({ queryKey: COMPANY_IMPORTS_KEY }),
            queryClient.invalidateQueries({ queryKey: CRM_KEY }),
          ])
          setEditing(false)
          onClose()
        }}
      />
    </>
  )
}
