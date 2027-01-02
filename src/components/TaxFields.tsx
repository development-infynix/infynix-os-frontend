import { FormField } from './FormField'
import { Select } from './Select'
import { gstinState } from '@/lib/gstin'
import { INDIAN_STATES } from '@/lib/organisation'

const STATES = [{ value: '', label: 'Not set' }, ...INDIAN_STATES.map(({ code, name }) => ({ value: code, label: name, meta: code }))]

/**
 * A customer's GSTIN and state (clients, companies, and the buyer on a quote
 * or proposal). The state decides CGST + SGST or IGST. A GSTIN starts with its
 * state, so typing one picks it.
 */
export function TaxFields({
  idPrefix,
  gstin,
  stateCode,
  onChange,
  error,
  disabled = false,
}: {
  idPrefix: string
  gstin: string
  stateCode: string
  onChange: (next: { gstin: string; stateCode: string }) => void
  error?: string
  disabled?: boolean
}) {
  return (
    <>
      <FormField label="GSTIN" htmlFor={`${idPrefix}-gstin`} error={error} hint="Optional. Fills in quotes and proposals.">
        <input
          id={`${idPrefix}-gstin`}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={15}
          value={gstin}
          onChange={(event) => {
            const next = event.target.value.toUpperCase().replace(/\s/g, '')
            onChange({ gstin: next, stateCode: gstinState(next) ?? stateCode })
          }}
          aria-invalid={!!error}
          disabled={disabled}
          className="field-input tabular-nums"
        />
      </FormField>
      <FormField label="State" htmlFor={`${idPrefix}-state`}>
        <Select
          id={`${idPrefix}-state`}
          aria-label="State"
          value={stateCode}
          options={STATES}
          onChange={(next) => onChange({ gstin, stateCode: next })}
          disabled={disabled}
        />
      </FormField>
    </>
  )
}
