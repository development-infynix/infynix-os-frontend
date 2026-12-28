import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormField'
import { Modal, ModalFooter } from '@/components/Modal'
import { ApiError } from '@/lib/api'
import { addCompany, COMPANIES_KEY } from '@/lib/companies'
import {
  CompanyFields,
  companyInput,
  emptyCompanyDraft,
  validateCompany,
  type CompanyFieldErrors,
} from './CompanyFields'

interface AddCompanyDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Adds a company: a name and contact person, and optionally the contact's phone, website, email and custom details. */
export function AddCompanyDialog({ open, onOpenChange }: AddCompanyDialogProps) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState(emptyCompanyDraft)
  const [errors, setErrors] = useState<CompanyFieldErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function close() {
    setDraft(emptyCompanyDraft())
    setErrors({})
    setServerError(null)
    onOpenChange(false)
  }

  async function save() {
    const next = validateCompany(draft)
    setErrors(next)
    if (Object.keys(next).length) return
    setSaving(true)
    setServerError(null)
    try {
      await addCompany(companyInput(draft))
      await queryClient.invalidateQueries({ queryKey: COMPANIES_KEY })
      close()
    } catch (error) {
      setServerError(
        error instanceof ApiError && error.status !== 500 ? error.message : 'Couldn’t add the company. Try again.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      busy={saving}
      title="Add a company"
      description="A business you sell to. Its opportunities go in Companies pipelines."
    >
      <form
        noValidate
        className="flex max-h-[min(60vh,30rem)] flex-col overflow-hidden"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-4">
          <FormError message={serverError} />
          <CompanyFields
            idPrefix="add-company"
            draft={draft}
            onChange={setDraft}
            errors={errors}
            disabled={saving}
            autoFocus
          />
        </div>
        <ModalFooter>
          <Button variant="secondary" onClick={close} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            {saving ? 'Adding…' : 'Add company'}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
