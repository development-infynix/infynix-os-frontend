import { FormField } from '@/components/FormField'
import { Select } from '@/components/Select'
import { TaxFields } from '@/components/TaxFields'
import { gstinProblem } from '@/lib/gstin'
import type { ImageChoice, Proposal, ProposalBuyer, ProposalDraft } from '@/lib/proposals'
import { TextArea } from './fields'
import type { UpdateDraft } from './useProposalDraft'

interface FieldsProps {
  draft: ProposalDraft
  update: UpdateDraft
}

/** The title, how long it's valid, and the document's own copy of the customer. */
export function DetailsFields({ draft, update }: FieldsProps) {
  const { buyer } = draft
  const setBuyer = (patch: Partial<ProposalBuyer>) =>
    update((d) => ({ ...d, buyer: { ...d.buyer, ...patch } }), `buyer-${Object.keys(patch).join()}`)
  const text = (key: 'name' | 'contact' | 'email' | 'phone', label: string, max: number, error?: string) => (
    <FormField label={label} htmlFor={`doc-${key}`} error={error}>
      <input
        id={`doc-${key}`}
        autoComplete="off"
        inputMode={key === 'email' ? 'email' : key === 'phone' ? 'tel' : undefined}
        maxLength={max}
        value={buyer[key]}
        onChange={(event) => setBuyer({ [key]: event.target.value })}
        aria-invalid={!!error}
        className="field-input"
      />
    </FormField>
  )
  return (
    <div className="flex flex-col gap-4">
      <FormField label="Title" htmlFor="doc-title" error={draft.title.trim() ? undefined : 'Give it a title'}>
        <input
          id="doc-title"
          maxLength={160}
          value={draft.title}
          onChange={(event) => update((d) => ({ ...d, title: event.target.value }), 'title')}
          aria-invalid={!draft.title.trim()}
          className="field-input"
        />
      </FormField>
      <FormField label="Valid until" htmlFor="doc-valid">
        <input
          id="doc-valid"
          type="date"
          value={draft.validUntil ?? ''}
          onChange={(event) => update((d) => ({ ...d, validUntil: event.target.value || null }), 'valid')}
          className="field-input"
        />
      </FormField>
      {text('name', 'Customer', 160, buyer.name.trim() ? undefined : 'Enter the customer’s name')}
      <div className="grid gap-4 sm:grid-cols-2">
        {text('contact', 'Contact person', 160)}
        {text('phone', 'Phone', 50)}
      </div>
      {text('email', 'Email', 254)}
      <FormField label="Address" htmlFor="doc-address">
        <TextArea id="doc-address" rows={2} max={500} value={buyer.address} onChange={(address) => setBuyer({ address })} />
      </FormField>
      <TaxFields
        idPrefix="doc"
        gstin={buyer.gstin}
        stateCode={buyer.stateCode}
        onChange={setBuyer}
        error={gstinProblem(buyer.gstin, buyer.stateCode) ?? undefined}
      />
    </div>
  )
}

/** The seal and signature, from the ones the Owner keeps in Organisation. */
export function SignOffFields({ draft, update, proposal }: FieldsProps & { proposal: Proposal }) {
  const options = (choices: ImageChoice[]) => [{ value: '', label: 'None' }, ...choices.map(({ id, title }) => ({ value: id, label: title }))]
  if (!proposal.seals.length && !proposal.signatures.length) {
    return <p className="text-label text-ink-3">No seals or signatures yet. The Owner adds them in System › Organisation.</p>
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField label="Signature" htmlFor="doc-signature">
        <Select
          id="doc-signature"
          aria-label="Signature"
          value={draft.signatureId ?? ''}
          options={options(proposal.signatures)}
          onChange={(id) => update((d) => ({ ...d, signatureId: id || null }))}
        />
      </FormField>
      <FormField label="Seal" htmlFor="doc-seal">
        <Select
          id="doc-seal"
          aria-label="Seal"
          value={draft.sealId ?? ''}
          options={options(proposal.seals)}
          onChange={(id) => update((d) => ({ ...d, sealId: id || null }))}
        />
      </FormField>
    </div>
  )
}
