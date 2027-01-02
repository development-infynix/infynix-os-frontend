import { useEffect, useState } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { Button } from '@/components/Button'
import { ApiError } from '@/lib/api'
import { MAX_PROPOSAL_IMAGE_BYTES, PROPOSAL_IMAGE_TYPES, uploadProposalImage } from '@/lib/proposals'

/** A text box that grows with its text. */
export function TextArea({
  id,
  value,
  onChange,
  max,
  rows = 3,
  placeholder,
  ...rest
}: {
  id?: string
  value: string
  onChange: (value: string) => void
  max?: number
  rows?: number
  placeholder?: string
  'aria-label'?: string
}) {
  return (
    <textarea
      id={id}
      rows={rows}
      maxLength={max}
      placeholder={placeholder}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="field-input field-sizing-content h-auto max-h-96 min-h-16 resize-y py-2 leading-5"
      {...rest}
    />
  )
}

/** A number with at most 2 decimals, kept as typed while it's being typed ("12." on the way to "12.5"). */
export function NumberField({
  value,
  onChange,
  max,
  min = 0,
  whole = false,
  suffix,
  ...rest
}: {
  id?: string
  value: number
  onChange: (value: number) => void
  max: number
  min?: number
  whole?: boolean
  suffix?: string
  'aria-label'?: string
}) {
  const [text, setText] = useState(String(value))
  const parse = (raw: string) => Math.min(max, Math.max(min, Number(raw) || 0))
  // Changed from outside (undo): show that instead.
  useEffect(() => {
    setText((current) => (parse(current) === value ? current : String(value)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <span className="relative block">
      <input
        {...rest}
        inputMode={whole ? 'numeric' : 'decimal'}
        autoComplete="off"
        value={text}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          const next = event.target.value.replace(/,/g, '').trim()
          if (!(whole ? /^\d*$/ : /^\d*\.?\d{0,2}$/).test(next)) return
          setText(next)
          onChange(parse(next))
        }}
        onBlur={() => setText(String(value))}
        className={`field-input tabular-nums ${suffix ? 'pr-8' : ''}`}
      />
      {suffix && (
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-label text-ink-3">
          {suffix}
        </span>
      )}
    </span>
  )
}

/** Uploads an image and hands back its file key. */
export function ImageField({
  url,
  hasImage,
  onUploaded,
  onRemove,
  label,
}: {
  url: string | undefined
  hasImage: boolean
  onUploaded: (image: { key: string; url: string }) => void
  onRemove: () => void
  label: string
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function choose(file: File | undefined) {
    if (!file) return
    if (!PROPOSAL_IMAGE_TYPES.includes(file.type)) return setError('Choose a PNG, JPEG or WebP image')
    if (file.size > MAX_PROPOSAL_IMAGE_BYTES) return setError('Choose an image under 4 MB')
    setBusy(true)
    setError(null)
    try {
      onUploaded(await uploadProposalImage(file))
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status !== 500 ? cause.message : 'Couldn’t upload it. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      {url && <img src={url} alt="" className="mb-2 max-h-40 w-full rounded-lg bg-canvas object-contain shadow-well" />}
      <div className="flex gap-2">
        {/* The input covers the button, so it takes the click, the keyboard and a dropped file. */}
        <span className="relative">
          <Button size="sm" loading={busy} tabIndex={-1} aria-hidden>
            {!busy && <ImagePlus size={15} strokeWidth={2} aria-hidden />}
            {busy ? 'Uploading…' : hasImage ? 'Replace' : 'Upload image'}
          </Button>
          <input
            type="file"
            accept={PROPOSAL_IMAGE_TYPES.join(',')}
            aria-label={label}
            disabled={busy}
            onChange={(event) => {
              void choose(event.target.files?.[0])
              event.target.value = ''
            }}
            className="absolute inset-0 w-full cursor-pointer opacity-0"
          />
        </span>
        {hasImage && (
          <Button size="sm" className="text-danger" onClick={onRemove} disabled={busy}>
            <Trash2 size={15} strokeWidth={2} aria-hidden />
            Remove
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-caption text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
