import { useQueryClient } from '@tanstack/react-query'
import { ImageUp, Pencil, Plus, Signature, Stamp, Trash2 } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { AlertDialog } from '@/components/Alert'
import { Button } from '@/components/Button'
import { Tooltip } from '@/components/Tooltip'
import { ApiError } from '@/lib/api'
import {
  LOGO_TYPES,
  MAX_LOGO_BYTES,
  MAX_ORGANISATION_IMAGES,
  ORGANISATION_KEY,
  removeOrganisationImage,
  renameOrganisationImage,
  uploadOrganisationImage,
  type Organisation,
  type OrganisationImage,
  type OrganisationImageKind,
} from '@/lib/organisation'

const failure = (error: unknown, fallback: string) =>
  error instanceof ApiError && error.status !== 500 ? error.message : fallback

const COPY: Record<
  OrganisationImageKind,
  { heading: string; noun: string; caption: string; placeholder: string; Icon: typeof Stamp }
> = {
  seal: {
    heading: 'Seals',
    noun: 'seal',
    caption: 'Stamped on quotes, proposals and invoices.',
    placeholder: 'e.g. Company seal',
    Icon: Stamp,
  },
  signature: {
    heading: 'Signatures',
    noun: 'signature',
    caption: 'Authorised signatures for quotes, proposals and invoices.',
    placeholder: 'e.g. Rahul Menon, Director',
    Icon: Signature,
  },
}

const sizeLabel = (bytes: number) =>
  bytes < 1024 ? `${bytes} B` : `${Math.max(1, Math.round(bytes / 1024))} KB`

/** A starting title from the file's name: "company-seal_final.png" → "Company seal final". */
const titleFromFile = (name: string) => {
  const base = name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim()
  return base ? (base[0].toUpperCase() + base.slice(1)).slice(0, 80) : ''
}

/**
 * Admin › Manage › Organisation: the company's seals or signatures, each with
 * a title. The one place other modules take them from. Laid out like the logo
 * card: an upload slot while empty, then the tiles, with Add / Add more in the
 * footer. Pick an image, check the preview, name it, upload. Each change
 * saves on its own, straight away: none of it is part of the form's Save.
 */
export function OrganisationImagesSection({ kind, data }: { kind: OrganisationImageKind; data: Organisation }) {
  const queryClient = useQueryClient()
  const ids = useId()
  const copy = COPY[kind]
  const images = kind === 'seal' ? data.seals : data.signatures
  const full = images.length >= MAX_ORGANISATION_IMAGES
  const inputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)

  // The chosen file's preview link lives only while it's chosen.
  useEffect(() => {
    if (!file) return setPreview(null)
    const link = URL.createObjectURL(file)
    setPreview(link)
    return () => URL.revokeObjectURL(link)
  }, [file])

  function pick(next: File | undefined) {
    setError(null)
    if (!next) return
    if (!LOGO_TYPES.includes(next.type) && !/\.svg$/i.test(next.name)) {
      return setError('Use a PNG, JPEG, WebP or SVG image.')
    }
    if (next.size > MAX_LOGO_BYTES) return setError('The image can be at most 512 KB.')
    setFile(next)
    setTitle(titleFromFile(next.name))
  }

  const discard = () => {
    setFile(null)
    setTitle('')
    setError(null)
  }

  async function upload() {
    if (!file) return
    if (!title.trim()) return setError(`Give the ${copy.noun} a title.`)
    setError(null)
    setProgress(0)
    try {
      queryClient.setQueryData(ORGANISATION_KEY, await uploadOrganisationImage(kind, title.trim(), file, setProgress))
      discard()
    } catch (e) {
      setError(failure(e, `Couldn’t upload the ${copy.noun}. Try again.`))
    } finally {
      setProgress(null)
    }
  }

  const uploading = progress !== null

  const openPicker = () => inputRef.current?.click()

  return (
    <section className="overflow-hidden rounded-xl bg-surface shadow-lift">
      {/* The slot, like the logo's: the upload target while empty, then the tiles. */}
      <div className="border-b border-line bg-canvas p-3">
        {file ? (
          /* Chosen, not uploaded yet: the preview, its title, then Upload. */
          <div className="overflow-hidden rounded-lg border border-line bg-surface">
            <Paper className="h-36">
              {preview && <img src={preview} alt="" className="max-h-full max-w-full object-contain" />}
            </Paper>
            <div className="flex flex-col gap-2 border-t border-line p-3">
              <label htmlFor={`${ids}-title`} className="text-label font-medium text-ink-2">
                Title
              </label>
              <input
                id={`${ids}-title`}
                className="field-input"
                maxLength={80}
                placeholder={copy.placeholder}
                value={title}
                autoFocus
                disabled={uploading}
                onChange={(e) => {
                  setTitle(e.target.value)
                  setError(null)
                }}
                onKeyDown={(e) => {
                  // Enter uploads instead of submitting the organisation form.
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void upload()
                  }
                }}
              />
              <p className="text-caption text-ink-3">Shown when picking a {copy.noun} for a document.</p>
              <div className="mt-1 flex justify-end gap-2">
                <Button type="button" size="sm" variant="secondary" onClick={discard} disabled={uploading}>
                  Cancel
                </Button>
                <Button type="button" size="sm" variant="primary" onClick={() => void upload()} loading={uploading}>
                  {!uploading && <ImageUp size={15} strokeWidth={2} aria-hidden />}
                  {uploading ? `Uploading ${Math.round(progress * 100)}%` : `Upload ${copy.noun}`}
                </Button>
              </div>
            </div>
          </div>
        ) : images.length > 0 ? (
          <ul className="grid grid-cols-2 gap-3">
            {images.map((image) => (
              <ImageTile key={image.id} image={image} noun={copy.noun} />
            ))}
          </ul>
        ) : (
          <button
            type="button"
            onClick={openPicker}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              pick(e.dataTransfer.files?.[0])
            }}
            className={`flex h-40 w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed transition-colors ${
              dragging
                ? 'border-secondary text-secondary-text'
                : 'border-line-strong text-ink-3 hover:border-secondary hover:text-secondary-text'
            }`}
          >
            <copy.Icon size={30} strokeWidth={1.6} aria-hidden />
            <span className="text-label font-medium">Click to upload a {copy.noun}</span>
          </button>
        )}
      </div>

      {/* The footer, like the logo's: what it is, then the action. */}
      <div className="p-4">
        <p className="text-label font-medium text-ink-2">{copy.heading}</p>
        <p className="text-caption text-ink-3">
          {copy.caption} PNG with a transparent background works best, up to 512 KB.
        </p>
        {full && !file && (
          <p className="mt-1 text-caption text-ink-3">
            You have {MAX_ORGANISATION_IMAGES}, the most you can keep. Remove one to add another.
          </p>
        )}
        {error && <p className="mt-1 text-caption text-danger">{error}</p>}
        {!file && (
          <div className="mt-3 flex gap-2 border-t border-line pt-3">
            <Button type="button" size="sm" variant="secondary" onClick={openPicker} disabled={full}>
              <Plus size={15} strokeWidth={2} aria-hidden />
              {images.length ? 'Add more' : 'Add'}
            </Button>
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={[...LOGO_TYPES, '.svg'].join(',')}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            const next = e.target.files?.[0]
            e.target.value = ''
            pick(next)
          }}
        />
      </div>
    </section>
  )
}

function ImageTile({ image, noun }: { image: OrganisationImage; noun: string }) {
  const queryClient = useQueryClient()
  const ids = useId()
  const [renaming, setRenaming] = useState(false)
  const [title, setTitle] = useState(image.title)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [removing, setRemoving] = useState(false)

  const cancel = () => {
    setRenaming(false)
    setTitle(image.title)
    setError(null)
  }

  async function rename() {
    const next = title.trim()
    if (!next) return setError('Give it a title.')
    if (next === image.title) return cancel()
    setSaving(true)
    setError(null)
    try {
      queryClient.setQueryData(ORGANISATION_KEY, await renameOrganisationImage(image.id, next))
      setRenaming(false)
    } catch (e) {
      setError(failure(e, 'Couldn’t rename it. Try again.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <li className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-line bg-surface">
      <Paper className="h-28">
        <img src={image.url} alt={image.title} className="max-h-full max-w-full object-contain" />
      </Paper>

      {renaming ? (
        <div className="border-t border-line p-2">
          <label htmlFor={`${ids}-title`} className="sr-only">
            Title
          </label>
          <input
            id={`${ids}-title`}
            className="field-input"
            maxLength={80}
            value={title}
            autoFocus
            onChange={(e) => {
              setTitle(e.target.value)
              setError(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void rename()
              } else if (e.key === 'Escape') {
                e.preventDefault()
                cancel()
              }
            }}
          />
          {error && <p className="mt-1 text-caption text-danger">{error}</p>}
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={cancel} disabled={saving}>
              Cancel
            </Button>
            <Button type="button" size="sm" variant="primary" onClick={() => void rename()} loading={saving}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-1 border-t border-line py-1.5 pl-3 pr-1">
          <div className="min-w-0 flex-1">
            <p className="truncate text-label font-medium text-ink">{image.title}</p>
            <p className="text-caption text-ink-3 tabular-nums">{sizeLabel(image.size)}</p>
          </div>
          <Tooltip content="Rename">
            <button
              type="button"
              onClick={() => setRenaming(true)}
              aria-label={`Rename ${image.title}`}
              className="grid size-8 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface-hover hover:text-ink"
            >
              <Pencil size={15} strokeWidth={1.9} />
            </button>
          </Tooltip>
          <Tooltip content="Remove">
            <button
              type="button"
              onClick={() => setRemoving(true)}
              aria-label={`Remove ${image.title}`}
              className="grid size-8 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface-hover hover:text-danger"
            >
              <Trash2 size={15} strokeWidth={1.9} />
            </button>
          </Tooltip>
        </div>
      )}

      <AlertDialog
        open={removing}
        onOpenChange={setRemoving}
        tone="danger"
        icon={null}
        width="compact"
        title={`Remove ${image.title}?`}
        description={`It won’t be offered on new documents. Documents that already show this ${noun} keep it.`}
        confirmLabel="Remove"
        pendingLabel="Removing…"
        onConfirm={async () => {
          queryClient.setQueryData(ORGANISATION_KEY, await removeOrganisationImage(image.id))
        }}
      />
    </li>
  )
}

/**
 * White in both themes: seals and signatures print on white paper, and dark
 * ink (a blue stamp, a black signature) disappears on the dark canvas.
 */
function Paper({ className = '', children }: { className?: string; children: ReactNode }) {
  return <div className={`flex items-center justify-center bg-white p-2 ${className}`}>{children}</div>
}
