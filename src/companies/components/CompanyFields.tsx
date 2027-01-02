import { useQuery } from '@tanstack/react-query'
import { Info } from 'lucide-react'
import { FormField } from '@/components/FormField'
import { TaxFields } from '@/components/TaxFields'
import { gstinProblem } from '@/lib/gstin'
import { CustomDetailsEditor } from '@/clients/components/CustomDetailsEditor'
import { emptyDetailRows, rowsToDetails, type CustomDetailRow } from '@/lib/clients'
import { similarCompaniesQuery, type CompanyInput } from '@/lib/companies'
import { useDebouncedValue } from '@/lib/use-debounced-value'

/** What the company form edits. */
export interface CompanyDraft {
  name: string
  contactName: string
  website: string
  email: string
  phone: string
  gstin: string
  stateCode: string
  details: CustomDetailRow[]
}

export interface CompanyFieldErrors {
  name?: string
  contactName?: string
  website?: string
  email?: string
  gstin?: string
}

export const emptyCompanyDraft = (): CompanyDraft => ({
  name: '',
  contactName: '',
  website: '',
  email: '',
  phone: '',
  gstin: '',
  stateCode: '',
  details: emptyDetailRows(),
})

/** "acme.com", "www.acme.com", "https://acme.com/about": a host with a dot. Same rule as the server. */
const WEBSITE_RE = /^([a-z][a-z0-9+.-]*:\/\/)?[^\s/?#:]+\.[^\s/?#:]+(:\d+)?([/?#]\S*)?$/i

/** Checks the form; an empty object means it can be saved. The name and contact person are required. */
export function validateCompany(draft: CompanyDraft): CompanyFieldErrors {
  const errors: CompanyFieldErrors = {}
  if (!draft.name.trim()) errors.name = 'Enter the company’s name'
  if (!draft.contactName.trim()) errors.contactName = 'Enter the contact person'
  if (draft.website.trim() && !WEBSITE_RE.test(draft.website.trim())) errors.website = 'Enter a website like acme.com'
  if (draft.email.trim() && !/^\S+@\S+\.\S+$/.test(draft.email.trim())) {
    errors.email = 'Enter a valid email, like hello@acme.com'
  }
  const gstin = gstinProblem(draft.gstin, draft.stateCode)
  if (gstin) errors.gstin = gstin
  return errors
}

/** The request body: blank optional fields go as null. */
export const companyInput = (draft: CompanyDraft): CompanyInput => ({
  name: draft.name.trim(),
  contactName: draft.contactName.trim(),
  website: draft.website.trim() || null,
  email: draft.email.trim() || null,
  phone: draft.phone.trim() || null,
  gstin: draft.gstin.trim(),
  stateCode: draft.stateCode,
  customDetails: rowsToDetails(draft.details),
})

interface CompanyFieldsProps {
  idPrefix: string
  draft: CompanyDraft
  onChange: (draft: CompanyDraft) => void
  errors: CompanyFieldErrors
  disabled?: boolean
  /** When editing: the company itself isn't "another company with this name". */
  excludeId?: string
  autoFocus?: boolean
}

/**
 * Name, contact person and their phone, website, email and custom details. A name another company
 * already has only shows a note (branches and different firms can share
 * one); the same website, email or phone is refused by the server.
 */
export function CompanyFields({
  idPrefix,
  draft,
  onChange,
  errors,
  disabled = false,
  excludeId,
  autoFocus = false,
}: CompanyFieldsProps) {
  const set = (patch: Partial<CompanyDraft>) => onChange({ ...draft, ...patch })
  const name = useDebouncedValue(draft.name.trim(), 400)
  const { data: sameName = [] } = useQuery(similarCompaniesQuery(name, excludeId))

  return (
    <>
      <FormField label="Name" htmlFor={`${idPrefix}-name`} error={errors.name}>
        <input
          id={`${idPrefix}-name`}
          autoFocus={autoFocus}
          autoComplete="organization"
          value={draft.name}
          onChange={(event) => set({ name: event.target.value })}
          aria-invalid={!!errors.name}
          aria-describedby={sameName.length ? `${idPrefix}-same-name` : undefined}
          disabled={disabled}
          className="field-input"
        />
        {sameName.length > 0 && !errors.name && (
          <p
            id={`${idPrefix}-same-name`}
            className="mt-1.5 flex items-start gap-1.5 text-caption text-ink-2"
          >
            <Info size={13} strokeWidth={2} className="mt-px shrink-0 text-ink-3" aria-hidden />
            <span>
              Already on file:{' '}
              {sameName
                .map((company) => (company.domain ? `${company.name} (${company.domain})` : company.name))
                .join(', ')}
              . Fine if this is a different company or branch.
            </span>
          </p>
        )}
      </FormField>
      <FormField label="Contact person" htmlFor={`${idPrefix}-contact`} error={errors.contactName}>
        <input
          id={`${idPrefix}-contact`}
          autoComplete="name"
          placeholder="Who you talk to there"
          value={draft.contactName}
          onChange={(event) => set({ contactName: event.target.value })}
          aria-invalid={!!errors.contactName}
          disabled={disabled}
          className="field-input"
        />
      </FormField>
      <FormField label="Contact phone" htmlFor={`${idPrefix}-phone`} hint="The contact person’s number.">
        <input
          id={`${idPrefix}-phone`}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={draft.phone}
          onChange={(event) => set({ phone: event.target.value })}
          disabled={disabled}
          className="field-input"
        />
      </FormField>
      <FormField
        label="Website"
        htmlFor={`${idPrefix}-website`}
        error={errors.website}
        hint="Used to spot duplicates: one company per website."
      >
        <input
          id={`${idPrefix}-website`}
          inputMode="url"
          autoComplete="url"
          placeholder="acme.com"
          value={draft.website}
          onChange={(event) => set({ website: event.target.value })}
          aria-invalid={!!errors.website}
          disabled={disabled}
          className="field-input"
        />
      </FormField>
      <FormField label="Email" htmlFor={`${idPrefix}-email`} error={errors.email}>
        <input
          id={`${idPrefix}-email`}
          type="email"
          inputMode="email"
          autoComplete="off"
          value={draft.email}
          onChange={(event) => set({ email: event.target.value })}
          aria-invalid={!!errors.email}
          disabled={disabled}
          className="field-input"
        />
      </FormField>
      <TaxFields idPrefix={idPrefix} gstin={draft.gstin} stateCode={draft.stateCode} onChange={set} error={errors.gstin} disabled={disabled} />
      <CustomDetailsEditor rows={draft.details} onChange={(details) => set({ details })} disabled={disabled} />
    </>
  )
}
