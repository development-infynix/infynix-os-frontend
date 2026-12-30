import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, ImageUp, Trash2, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/Button'
import { FormError, FormField } from '@/components/FormField'
import { Loader } from '@/components/Loader'
import { Select } from '@/components/Select'
import { ApiError } from '@/lib/api'
import { sessionQuery } from '@/lib/auth'
import {
  INDIAN_STATES,
  LOGO_TYPES,
  MAX_LOGO_BYTES,
  ORGANISATION_KEY,
  organisationQuery,
  removeOrganisationLogo,
  samplePrefixNumber,
  suggestPrefix,
  updateOrganisation,
  uploadOrganisationLogo,
  type Organisation,
  type OrganisationInput,
} from '@/lib/organisation'
import { OrganisationImagesSection } from './OrganisationImagesSection'

const failure = (error: unknown, fallback: string) =>
  error instanceof ApiError && error.status !== 500 ? error.message : fallback

/**
 * Admin › Manage › Organisation: the company's name, logo, address, PIN code,
 * state, GSTIN, document prefix, seals and signatures. Opened from the Organisation card.
 */
export function OrganisationDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [busy, setBusy] = useState(false)
  const { data, isPending, isError, refetch } = useQuery({ ...organisationQuery(), enabled: open })

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      dialog.focus()
    } else if (!open && dialog.open) dialog.close()
  }, [open])

  const close = () => {
    if (!busy) onClose()
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => e.target === e.currentTarget && close()}
      tabIndex={-1}
      className="app-drawer w-full max-w-sheet border-0 bg-surface p-0 text-ink shadow-dialog outline-none"
    >
      {open && (
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
            <div className="mr-auto min-w-0">
              <h2 id={titleId} className="text-body font-semibold text-ink">
                Organisation settings
              </h2>
              <p className="text-caption text-ink-3">Used on invoices and across the app</p>
            </div>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="grid size-9 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface-hover hover:text-ink"
            >
              <X size={18} strokeWidth={1.9} />
            </button>
          </div>
          {isPending ? (
            <div className="grid flex-1 place-items-center bg-canvas">
              <Loader label="Loading organisation" />
            </div>
          ) : isError ? (
            <div className="grid flex-1 place-items-center bg-canvas px-4 text-center">
              <div>
                <p className="text-body text-ink-2">Couldn’t load the organisation settings.</p>
                <Button size="sm" variant="secondary" className="mt-3" onClick={() => void refetch()}>
                  Try again
                </Button>
              </div>
            </div>
          ) : (
            <OrganisationForm data={data} onBusyChange={setBusy} />
          )}
        </div>
      )}
    </dialog>
  )
}

const toInput = (o: Organisation): OrganisationInput => ({
  name: o.name,
  gstin: o.gstin ?? '',
  docPrefix: o.docPrefix ?? '',
  address: o.address ?? '',
  pinCode: o.pinCode ?? '',
  stateCode: o.stateCode,
})

function OrganisationForm({ data, onBusyChange }: { data: Organisation; onBusyChange: (busy: boolean) => void }) {
  const queryClient = useQueryClient()
  const ids = useId()
  const [form, setForm] = useState<OrganisationInput>(() => toInput(data))
  // The example prefix comes from this company's own name (Infynix → INF), never a fixed one.
  const examplePrefix = suggestPrefix(form.name) || 'ABC'
  const prefixShown = form.docPrefix?.trim() || examplePrefix
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const baseline = JSON.stringify(toInput(data))
  const dirty = JSON.stringify(form) !== baseline

  const set = <K extends keyof OrganisationInput>(key: K, value: OrganisationInput[K]) => {
    setSaved(false)
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function save() {
    if (!form.name.trim()) return setError('Give the organisation a name.')
    setSaving(true)
    onBusyChange(true)
    setError(null)
    try {
      const next = await updateOrganisation({
        ...form,
        gstin: form.gstin?.trim() || null,
        docPrefix: form.docPrefix?.trim() || null,
        address: form.address?.trim() || null,
        pinCode: form.pinCode?.trim() || null,
      })
      queryClient.setQueryData(ORGANISATION_KEY, next)
      // What the server stored (upper-cased GSTIN, trimmed fields) becomes the form.
      setForm(toInput(next))
      // The name is the company's name: the sidebar shows it from the session.
      if (next.name !== data.name) await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey })
      setSaved(true)
    } catch (e) {
      setError(failure(e, 'Couldn’t save. Try again.'))
    } finally {
      setSaving(false)
      onBusyChange(false)
    }
  }

  return (
    <>
      <form
        id={`${ids}-form`}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
        className="relative min-h-0 flex-1 overflow-y-auto bg-canvas px-4 py-4"
      >
        {error && (
          <div className="mb-3">
            <FormError message={error} />
          </div>
        )}
        <div className="flex flex-col gap-4">
          <LogoSection data={data} />

          <section className="flex flex-col gap-4 rounded-xl bg-surface p-4 shadow-lift">
            <FormField label="Organisation name" htmlFor={`${ids}-name`}>
              <input
                id={`${ids}-name`}
                className="field-input"
                value={form.name}
                maxLength={120}
                onChange={(e) => set('name', e.target.value)}
                autoComplete="organization"
              />
            </FormField>
            <FormField
              label="GSTIN"
              htmlFor={`${ids}-gstin`}
              hint="Optional. 15 characters; starts with your state’s code (Kerala: 32)."
            >
              <input
                id={`${ids}-gstin`}
                className="field-input font-mono uppercase tracking-wide"
                value={form.gstin ?? ''}
                maxLength={15}
                placeholder="32ABCDE1234F1Z5"
                onChange={(e) => set('gstin', e.target.value.toUpperCase().replace(/\s/g, ''))}
                spellCheck={false}
              />
            </FormField>
            <FormField
              label="Document prefix"
              htmlFor={`${ids}-prefix`}
              hint={
                <>
                  Starts invoice, receipt and payment numbers:{' '}
                  <span className="font-mono text-ink-2">{samplePrefixNumber(prefixShown)}</span>
                </>
              }
            >
              <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <input
                    id={`${ids}-prefix`}
                    className="field-input w-full pr-8 font-mono uppercase tracking-wide"
                    value={form.docPrefix ?? ''}
                    maxLength={6}
                    placeholder={examplePrefix}
                    onChange={(e) => set('docPrefix', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    spellCheck={false}
                    autoComplete="off"
                  />
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center font-mono text-ink-3"
                  >
                    -
                  </span>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => set('docPrefix', suggestPrefix(form.name))}
                  disabled={!form.name.trim()}
                >
                  Suggest
                </Button>
              </div>
            </FormField>
          </section>

          <section className="flex flex-col gap-4 rounded-xl bg-surface p-4 shadow-lift">
            <FormField label="Address" htmlFor={`${ids}-address`}>
              <textarea
                id={`${ids}-address`}
                rows={3}
                maxLength={500}
                className="field-input h-auto min-h-20 resize-y py-2 leading-6"
                value={form.address ?? ''}
                onChange={(e) => set('address', e.target.value)}
                autoComplete="street-address"
              />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
              <FormField label="PIN code" htmlFor={`${ids}-pin`}>
                <input
                  id={`${ids}-pin`}
                  className="field-input tabular-nums"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="682001"
                  value={form.pinCode ?? ''}
                  onChange={(e) => set('pinCode', e.target.value.replace(/\D/g, ''))}
                  autoComplete="postal-code"
                />
              </FormField>
              <FormField label="State" htmlFor={`${ids}-state`}>
                <Select
                  id={`${ids}-state`}
                  value={form.stateCode}
                  onChange={(value) => set('stateCode', value)}
                  options={INDIAN_STATES.map((state) => ({ value: state.code, label: state.name, meta: state.code }))}
                />
              </FormField>
            </div>
            <p className="text-caption text-ink-3">Country: India</p>
          </section>

          <OrganisationImagesSection kind="seal" data={data} />
          <OrganisationImagesSection kind="signature" data={data} />
        </div>
      </form>
      <div className="flex items-center gap-2 border-t border-line bg-canvas/60 px-5 py-3.5">
        <p className="mr-auto text-caption text-ink-3" aria-live="polite">
          {saved && !dirty ? 'Saved' : dirty ? 'Unsaved changes' : ''}
        </p>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setForm(toInput(data))
            setError(null)
          }}
          disabled={!dirty || saving}
        >
          Reset
        </Button>
        <Button size="sm" variant="primary" type="submit" form={`${ids}-form`} loading={saving} disabled={!dirty}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </>
  )
}

/** The logo uploads (and removes) on its own, straight away: it isn't part of Save. */
function LogoSection({ data }: { data: Organisation }) {
  const queryClient = useQueryClient()
  const inputRef = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function upload(file: File) {
    setError(null)
    if (!LOGO_TYPES.includes(file.type)) return setError('Use a PNG, JPEG, WebP or SVG image.')
    if (file.size > MAX_LOGO_BYTES) return setError('The logo can be at most 512 KB.')
    setProgress(0)
    try {
      // Only the logo changes: the form's unsaved edits stay as they are.
      const next = await uploadOrganisationLogo(file, setProgress)
      queryClient.setQueryData(ORGANISATION_KEY, next)
    } catch (e) {
      setError(failure(e, 'Couldn’t upload the logo. Try again.'))
    } finally {
      setProgress(null)
    }
  }

  async function remove() {
    setRemoving(true)
    setError(null)
    try {
      queryClient.setQueryData(ORGANISATION_KEY, await removeOrganisationLogo())
    } catch (e) {
      setError(failure(e, 'Couldn’t remove the logo. Try again.'))
    } finally {
      setRemoving(false)
    }
  }

  return (
    <section className="overflow-hidden rounded-xl bg-surface shadow-lift">
      {/* The slot: the logo as it will show, on the canvas. Empty, it's the upload target. */}
      <div className="border-b border-line bg-canvas p-3">
        {data.logo ? (
          <div className="grid h-40 place-items-center rounded-lg">
            <img src={data.logo.url} alt="Organisation logo" className="max-h-36 max-w-full object-contain" />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={progress !== null}
            className="flex h-40 w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-line-strong text-ink-3 transition-colors hover:border-secondary hover:text-secondary-text disabled:opacity-60"
          >
            <Building2 size={30} strokeWidth={1.6} aria-hidden />
            <span className="text-label font-medium">
              {progress !== null ? `Uploading ${Math.round(progress * 100)}%` : 'Click to upload your logo'}
            </span>
          </button>
        )}
      </div>
      <div className="p-4">
        <div>
          <p className="text-label font-medium text-ink-2">Logo</p>
          <p className="text-caption text-ink-3">PNG, JPEG, WebP or SVG, up to 512 KB. Square works best.</p>
          {error && <p className="mt-1 text-caption text-danger">{error}</p>}
        </div>
        <div className="mt-3 flex gap-2 border-t border-line pt-3">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => inputRef.current?.click()}
            loading={progress !== null}
          >
            {progress === null && <ImageUp size={15} strokeWidth={2} aria-hidden />}
            {progress !== null ? `Uploading ${Math.round(progress * 100)}%` : data.logo ? 'Re-upload' : 'Upload'}
          </Button>
          {data.logo && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => void remove()}
              loading={removing}
              className="text-danger"
            >
              {!removing && <Trash2 size={15} strokeWidth={2} aria-hidden />}
              Delete
            </Button>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={[...LOGO_TYPES, '.svg'].join(',')}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void upload(file)
          }}
        />
      </div>
    </section>
  )
}
