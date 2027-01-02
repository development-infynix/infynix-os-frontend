import { Fragment, useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { KIND_LABEL, type ProposalBlock, type ProposalDocument, type ProposalItem } from '@/lib/proposals'
import { INDIAN_STATES } from '@/lib/organisation'
import type { Recurrence } from '../pricing'
import './document.css'

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 })
/** Always two decimals: columns line up. Formatted from the decimal string, so large totals keep every paisa. */
const money = (amount: string) => rupees.format(amount as unknown as number)

/** "2 Jan 2027" whoever opens it: a sent document reads the same everywhere. */
const dayFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const formatDay = (day: string) => dayFormat.format(new Date(`${day}T00:00:00Z`))

const EVERY: Record<Recurrence, string> = {
  one_time: 'One time',
  monthly: 'Every month',
  quarterly: 'Every quarter',
  yearly: 'Every year',
}

const paise = (amount: string) => BigInt(amount.replace('.', ''))
const fromPaise = (value: bigint) => `${value / 100n}.${String(value % 100n).padStart(2, '0')}`

/** The totals of some of the document's lines, added up from the lines themselves. */
function totalsOf(doc: ProposalDocument, wanted: (item: ProposalItem) => boolean) {
  const sum = { gross: 0n, discount: 0n, taxable: 0n, tax: 0n, total: 0n }
  const by = new Map<Recurrence, bigint>()
  const rows = doc.items.flatMap((item, index) => {
    const line = doc.totals.lines[index]
    if (!line || !wanted(item)) return []
    for (const key of ['gross', 'discount', 'taxable', 'tax', 'total'] as const) sum[key] += paise(line[key])
    by.set(item.recurrence, (by.get(item.recurrence) ?? 0n) + paise(line.total))
    return [{ item, line }]
  })
  return { rows, sum, by }
}

/** White or dark text, whichever reads better on the accent. */
function onAccent(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.36 ? 'var(--paper-ink)' : 'var(--paper)'
}

interface DocumentViewProps {
  doc: ProposalDocument
  /** In the studio: pages whose content doesn't fit on the sheet, by id ("cover" for the cover). */
  onOverflow?: (pageIds: string[]) => void
  onPickBlock?: (pageId: string, blockId: string) => void
}

/** A quote or proposal as it prints: the same component on screen, in the studio's preview and on paper. */
export function DocumentView({ doc, onOverflow, onPickBlock }: DocumentViewProps) {
  const ref = useRef<HTMLDivElement>(null)
  const report = useRef(onOverflow)
  useEffect(() => {
    report.current = onOverflow
  })
  // Measure after every change, and again when images or fonts land.
  const last = useRef('')
  useEffect(() => {
    const root = ref.current
    if (!root || !onOverflow) return
    const measure = () => {
      const ids = [...root.querySelectorAll<HTMLElement>('[data-page]')].flatMap((body) =>
        body.scrollHeight > body.clientHeight + 1 ? [body.dataset.page!] : [],
      )
      if (ids.join() === last.current) return
      last.current = ids.join()
      report.current?.(ids)
    }
    measure()
    root.addEventListener('load', measure, true)
    void document.fonts.ready.then(measure)
    return () => root.removeEventListener('load', measure, true)
  })

  const style = { '--doc-accent': doc.design.accent, '--doc-on-accent': onAccent(doc.design.accent) } as CSSProperties
  return (
    <div ref={ref} className="doc" style={style}>
      {doc.kind === 'quote' ? <QuoteSheet doc={doc} /> : <ProposalSheets doc={doc} onPickBlock={onPickBlock} />}
    </div>
  )
}

/* ── Quote ────────────────────────────────────────────────────────────── */

function QuoteSheet({ doc }: { doc: ProposalDocument }) {
  const spacer = (
    <tr>
      <td />
    </tr>
  )
  return (
    <article className="doc-sheet doc-flow">
      <table className="doc-flow-table" role="presentation">
        <thead>{spacer}</thead>
        <tfoot>{spacer}</tfoot>
        <tbody>
          <tr>
            <td>
              <div className="doc-stack">
                <header className="flex items-start justify-between gap-[8mm]">
                  <Seller doc={doc} />
                  <div className="shrink-0 text-right">
                    <p className="doc-heading doc-accent">Quote</p>
                    <p className="mt-[1mm] font-semibold">{doc.code}</p>
                  </div>
                </header>
                <section className="flex justify-between gap-[8mm]">
                  <div className="min-w-0">
                    <p className="doc-eyebrow">For</p>
                    <Buyer doc={doc} />
                  </div>
                  <dl className="grid shrink-0 grid-cols-[auto_auto] content-start gap-x-[5mm] gap-y-[1mm]">
                    <dt className="doc-muted">Date</dt>
                    <dd className="text-right">{formatDay(doc.issuedOn)}</dd>
                    {doc.validUntil && (
                      <>
                        <dt className="doc-muted">Valid until</dt>
                        <dd className="text-right">{formatDay(doc.validUntil)}</dd>
                      </>
                    )}
                    {doc.taxMode !== 'none' && (
                      <>
                        <dt className="doc-muted">Place of supply</dt>
                        <dd className="text-right">{stateName(doc.buyer.stateCode) ?? doc.brand.stateName}</dd>
                      </>
                    )}
                  </dl>
                </section>
                <h2>{doc.title}</h2>
                <ItemsTable doc={doc} wanted={() => true} />
                {doc.notes && <TextSection title="Notes" text={doc.notes} />}
                {doc.terms && <TextSection title="Terms" text={doc.terms} />}
                <SignOff doc={doc} />
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </article>
  )
}

const stateName = (code: string) => INDIAN_STATES.find((state) => state.code === code)?.name

function Seller({ doc }: { doc: ProposalDocument }) {
  const { brand } = doc
  return (
    <div className="min-w-0">
      {brand.logoUrl && <img src={brand.logoUrl} alt="" className="mb-[3mm] max-h-[16mm] max-w-[60mm] object-contain object-left" />}
      <p className="text-[12pt] font-semibold">{brand.name}</p>
      <div className="doc-muted doc-lines text-[9pt]">
        {brand.address && <p>{brand.address}</p>}
        {(brand.address || brand.pinCode) && <p>{[brand.stateName, brand.pinCode].filter(Boolean).join(' ')}</p>}
        {brand.gstin && <p>GSTIN {brand.gstin}</p>}
      </div>
    </div>
  )
}

function Buyer({ doc }: { doc: ProposalDocument }) {
  const { buyer } = doc
  return (
    <>
      <p className="text-[12pt] font-semibold">{buyer.name}</p>
      <div className="doc-muted doc-lines text-[9pt]">
        {buyer.contact && <p>{buyer.contact}</p>}
        {buyer.address && <p>{buyer.address}</p>}
        {buyer.stateCode && <p>{stateName(buyer.stateCode)}</p>}
        {(buyer.email || buyer.phone) && <p>{[buyer.email, buyer.phone].filter(Boolean).join(' · ')}</p>}
        {buyer.gstin && <p>GSTIN {buyer.gstin}</p>}
      </div>
    </>
  )
}

function TextSection({ title, text }: { title: string; text: string }) {
  return (
    <section>
      <h2>{title}</h2>
      <Paragraphs text={text} />
    </section>
  )
}

/** The chosen signature and seal, over the company's name. */
function SignOff({ doc }: { doc: ProposalDocument }) {
  if (!doc.signature && !doc.seal) return null
  return (
    <div className="doc-keep flex items-end justify-end gap-[6mm]">
      {doc.seal && <img src={doc.seal.url} alt={doc.seal.title} className="h-[26mm] max-w-[40mm] object-contain" />}
      <div className="text-center">
        {doc.signature && <img src={doc.signature.url} alt="" className="mx-auto h-[18mm] max-w-[55mm] object-contain" />}
        <p className="border-t border-(--paper-line) pt-[1.5mm] font-semibold">{doc.signature?.title ?? doc.brand.name}</p>
        {doc.signature && <p className="doc-muted text-[9pt]">For {doc.brand.name}</p>}
      </div>
    </div>
  )
}

/* ── Items and totals ─────────────────────────────────────────────────── */

const number = (value: number) => value.toLocaleString('en-IN', { maximumFractionDigits: 2 })

function ItemsTable({ doc, wanted }: { doc: ProposalDocument; wanted: (item: ProposalItem) => boolean }) {
  const { rows, sum, by } = totalsOf(doc, wanted)
  const discounted = sum.discount > 0n
  const taxed = doc.taxMode !== 'none'
  const repeats = [...by].filter(([recurrence]) => recurrence !== 'one_time')
  if (!rows.length) return <p className="doc-muted">No items yet.</p>
  return (
    <div>
      <table className="doc-table">
        <thead>
          <tr>
            <th>Item</th>
            <th className="num">Qty</th>
            <th className="num">Rate</th>
            {discounted && <th className="num">Discount</th>}
            {taxed && <th className="num">GST</th>}
            <th className="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ item, line }) => (
            <tr key={item.id}>
              <td>
                <p className="font-semibold">{item.name || 'Unnamed item'}</p>
                {item.description && <p className="doc-muted doc-lines text-[9pt]">{item.description}</p>}
                {item.recurrence !== 'one_time' && <p className="doc-accent text-[9pt]">{EVERY[item.recurrence]}</p>}
              </td>
              <td className="num">{number(item.qty)}</td>
              <td className="num">{money(item.unitPrice.toFixed(2))}</td>
              {discounted && <td className="num">{item.discountPct ? `${number(item.discountPct)}%` : '–'}</td>}
              {taxed && <td className="num">{number(item.taxPct)}%</td>}
              {/* Before GST: GST is added once, in the totals below. */}
              <td className="num">{money(line.taxable)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="doc-totals mt-[3mm]">
        {discounted && (
          <>
            <Total label="Before discount" value={sum.gross} />
            <Total label="Discount" value={sum.discount} minus />
          </>
        )}
        {taxed && <Total label="Subtotal" value={sum.taxable} />}
        {doc.taxMode === 'cgst_sgst' && (
          <>
            <Total label="CGST" value={sum.tax / 2n} />
            <Total label="SGST" value={sum.tax / 2n} />
          </>
        )}
        {doc.taxMode === 'igst' && <Total label="IGST" value={sum.tax} />}
        {repeats.length ? (
          // One-off and repeating amounts are never added into one figure on the page.
          <>
            {by.has('one_time') && <Total label="One time" value={by.get('one_time')!} className="grand" />}
            {repeats.map(([recurrence, value], index) => (
              <Total key={recurrence} label={EVERY[recurrence]} value={value} className={index || by.has('one_time') ? 'font-semibold' : 'grand'} />
            ))}
          </>
        ) : (
          <Total label="Total" value={sum.total} className="grand" />
        )}
      </div>
    </div>
  )
}

function Total({ label, value, minus = false, className }: { label: string; value: bigint; minus?: boolean; className?: string }) {
  return (
    <div className={className}>
      <span>{label}</span>
      <span>
        {minus ? '− ' : ''}
        {money(fromPaise(value))}
      </span>
    </div>
  )
}

/* ── Proposal ─────────────────────────────────────────────────────────── */

function ProposalSheets({ doc, onPickBlock }: Pick<DocumentViewProps, 'doc' | 'onPickBlock'>) {
  const pages = doc.pages.filter((page) => !page.hidden)
  const first = doc.design.cover ? 2 : 1
  return (
    <>
      {doc.design.cover && <Cover doc={doc} />}
      {pages.map((page, index) => (
        <article key={page.id} className="doc-sheet doc-page" data-sheet={page.id} aria-label={page.title || `Page ${first + index}`}>
          <div className="doc-page-body doc-stack" data-page={page.id}>
            {page.blocks
              .filter((block) => !block.hidden)
              .map((block) => (
                <div
                  key={block.id}
                  onClick={onPickBlock && (() => onPickBlock(page.id, block.id))}
                  className={onPickBlock && 'cursor-pointer rounded-[1mm] outline-offset-[1.5mm] hover:outline-2 hover:outline-(--doc-accent)'}
                >
                  <Block block={block} doc={doc} />
                </div>
              ))}
          </div>
          <footer className="doc-foot">
            <span>{doc.brand.name}</span>
            <span>
              {doc.code} · {first + index}
            </span>
          </footer>
        </article>
      ))}
    </>
  )
}

function Cover({ doc }: { doc: ProposalDocument }) {
  const image = doc.design.coverKey ? doc.files[doc.design.coverKey] : undefined
  return (
    <article className="doc-sheet doc-page" data-sheet="cover" aria-label="Cover">
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-page="cover">
        <div className="flex h-[32mm] shrink-0 items-center px-[16mm]">
          {doc.brand.logoUrl ? (
            <img src={doc.brand.logoUrl} alt={doc.brand.name} className="max-h-[16mm] max-w-[70mm] object-contain object-left" />
          ) : (
            <p className="text-[14pt] font-semibold">{doc.brand.name}</p>
          )}
        </div>
        {image && <img src={image} alt="" className="h-[110mm] w-full shrink-0 object-cover" />}
        <div className="flex flex-1 flex-col justify-between gap-[10mm] bg-(--doc-accent) px-[16mm] py-[16mm] text-(--doc-on-accent)">
          <div>
            <p className="text-[11pt] font-semibold">{KIND_LABEL[doc.kind]}</p>
            <h1 className="mt-[3mm] text-[32pt] leading-[1.1] font-semibold tracking-[-0.02em]">{doc.title}</h1>
            {doc.design.tagline && <p className="mt-[5mm] max-w-[130mm] text-[13pt] leading-[1.4]">{doc.design.tagline}</p>}
          </div>
          <div className="flex items-end justify-between gap-[8mm]">
            <div className="min-w-0">
              <p className="text-[9pt]">Prepared for</p>
              <p className="text-[14pt] font-semibold">{doc.buyer.name}</p>
              {doc.buyer.contact && <p>{doc.buyer.contact}</p>}
            </div>
            <div className="shrink-0 text-right text-[9pt]">
              <p className="font-semibold">{doc.code}</p>
              <p>{formatDay(doc.issuedOn)}</p>
              {doc.validUntil && <p>Valid until {formatDay(doc.validUntil)}</p>}
            </div>
          </div>
        </div>
      </div>
    </article>
  )
}

function Paragraphs({ text }: { text: string }) {
  return (
    <div className="space-y-[2.5mm]">
      {text
        .split(/\n\s*\n/)
        .filter((part) => part.trim())
        .map((part, index) => (
          <p key={index} className="doc-lines">
            {part.split(/(\*\*[^*]+\*\*)/).map((bit, at) =>
              /^\*\*[^*]+\*\*$/.test(bit) ? <strong key={at}>{bit.slice(2, -2)}</strong> : <Fragment key={at}>{bit}</Fragment>,
            )}
          </p>
        ))}
    </div>
  )
}

/** `empty`: a hint on screen, and nothing at all on paper. */
const Titled = ({ title, empty = false, children }: { title: string; empty?: boolean; children: ReactNode }) => (
  <section className={empty ? 'print:hidden' : ''}>
    {title && <h2 className="mb-[2.5mm]">{title}</h2>}
    {children}
  </section>
)

function KeyValues({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <table className="doc-table">
      <tbody>
        {rows
          .filter((row) => row.label || row.value)
          .map((row, index) => (
            <tr key={index}>
              <td className="doc-muted w-[34%]">{row.label}</td>
              <td className="doc-lines font-medium">{row.value}</td>
            </tr>
          ))}
      </tbody>
    </table>
  )
}

function Block({ block, doc }: { block: ProposalBlock; doc: ProposalDocument }) {
  switch (block.type) {
    case 'hero': {
      const { eyebrow, heading, accent, subheading } = block.data
      return (
        <header>
          {eyebrow && <p className="doc-eyebrow mb-[1.5mm]">{eyebrow}</p>}
          <h2 className="doc-heading">
            {heading} {accent && <span className="doc-accent">{accent}</span>}
          </h2>
          {subheading && <p className="doc-muted doc-lines mt-[3mm] text-[12pt]">{subheading}</p>}
        </header>
      )
    }
    case 'richText':
      return block.data.text.trim() ? <Paragraphs text={block.data.text} /> : <Empty>Empty text</Empty>
    case 'bulletList': {
      const items = block.data.items.filter((item) => item.trim())
      return (
        <Titled title={block.data.title} empty={!items.length}>
          {items.length ? (
            <ul className={block.data.columns === 2 ? 'columns-2 gap-[8mm]' : ''}>
              {items.map((item, index) => (
                <li key={index} className="relative break-inside-avoid pb-[1.5mm] pl-[5mm]">
                  <span aria-hidden className="absolute top-[2mm] left-0 size-[1.6mm] rounded-full bg-(--doc-accent)" />
                  {item}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Empty list</Empty>
          )}
        </Titled>
      )
    }
    case 'cardGrid':
      return (
        <Titled title={block.data.title}>
          <div className={`grid gap-[4mm] ${block.data.columns === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {block.data.items.map((item, index) => (
              <div key={index} className="doc-box">
                <p className="font-semibold">{item.title}</p>
                <p className="doc-muted doc-lines mt-[1mm]">{item.desc}</p>
              </div>
            ))}
          </div>
        </Titled>
      )
    case 'steps':
      return (
        <Titled title={block.data.title}>
          <ol>
            {block.data.items.map((item, index) => (
              <li key={index} className="relative pb-[5mm] pl-[11mm] last:pb-0">
                {index < block.data.items.length - 1 && (
                  <span aria-hidden className="absolute top-[7mm] bottom-0 left-[3.3mm] w-[0.4mm] bg-(--paper-line)" />
                )}
                <span
                  aria-hidden
                  className="absolute top-0 left-0 grid size-[7mm] place-items-center rounded-full bg-(--doc-accent) text-[9pt] font-semibold text-(--doc-on-accent)"
                >
                  {index + 1}
                </span>
                <p className="pt-[0.6mm] font-semibold">{item.title}</p>
                <p className="doc-muted doc-lines">{item.desc}</p>
              </li>
            ))}
          </ol>
        </Titled>
      )
    case 'keyValueTable':
      return (
        <Titled title={block.data.title}>
          <KeyValues rows={block.data.rows} />
        </Titled>
      )
    case 'callout':
      return <div className={`doc-box doc-lines text-[12pt] font-medium ${block.data.text.trim() ? '' : 'print:hidden'}`}>{block.data.text || <Empty>Empty callout</Empty>}</div>
    case 'priceBox': {
      const { label, note, group } = block.data
      const { by } = totalsOf(doc, (item) => !group || item.group.trim() === group)
      const parts = [...by]
      return (
        <div className="doc-box flex items-center justify-between gap-[6mm]">
          <div className="min-w-0">
            <p className="text-[12pt] font-semibold">{label}</p>
            {note && <p className="doc-muted doc-lines">{note}</p>}
          </div>
          <div className="shrink-0 text-right tabular-nums">
            {(parts.length ? parts : ([['one_time', 0n]] as [Recurrence, bigint][])).map(([recurrence, value]) => (
              <p key={recurrence} className="doc-accent text-[18pt] leading-[1.3] font-semibold">
                {money(fromPaise(value))}
                {recurrence !== 'one_time' && <span className="doc-muted text-[9pt] font-normal"> {EVERY[recurrence].toLowerCase()}</span>}
              </p>
            ))}
            {doc.taxMode !== 'none' && <p className="doc-muted text-[8.5pt]">GST included</p>}
          </div>
        </div>
      )
    }
    case 'pricingTable': {
      const { title, groups, note } = block.data
      return (
        <Titled title={title}>
          <ItemsTable doc={doc} wanted={(item) => !groups.length || groups.includes(item.group.trim())} />
          {note && <p className="doc-muted doc-lines mt-[3mm]">{note}</p>}
        </Titled>
      )
    }
    case 'bankDetails': {
      const d = block.data
      const rows = [
        { label: 'Account name', value: d.accountName },
        { label: 'Account number', value: d.accountNumber },
        { label: 'IFSC', value: d.ifsc },
        { label: 'Bank', value: d.bank },
        { label: 'UPI', value: d.upi },
      ].filter((row) => row.value)
      return <Titled title={d.title} empty={!rows.length}>{rows.length ? <KeyValues rows={rows} /> : <Empty>No bank details yet</Empty>}</Titled>
    }
    case 'image': {
      const { key, caption, heightMm, fit } = block.data
      const url = key ? doc.files[key] : undefined
      return (
        <figure className={url ? '' : 'print:hidden'}>
          {url ? (
            <img
              src={url}
              alt={caption}
              style={{ height: `${heightMm}mm` }}
              className={`w-full rounded-[2mm] ${fit === 'cover' ? 'object-cover' : 'object-contain'}`}
            />
          ) : (
            <div style={{ height: `${heightMm}mm` }} className="doc-box grid place-items-center">
              <Empty>No image yet</Empty>
            </div>
          )}
          {caption && <figcaption className="doc-muted mt-[1.5mm] text-[9pt]">{caption}</figcaption>}
        </figure>
      )
    }
    case 'divider':
      return (
        <div style={{ paddingBlock: `${block.data.spacingMm / 2}mm` }}>
          <div className={block.data.line ? 'border-t border-(--paper-line)' : ''} />
        </div>
      )
    case 'closingStatement':
      return (
        <div>
          <p className="text-[14pt] font-semibold">{block.data.line1}</p>
          {block.data.line2 && <p className="doc-muted mt-[1mm]">{block.data.line2}</p>}
          <div className="mt-[6mm]">
            <SignOff doc={doc} />
          </div>
        </div>
      )
  }
}

/** A hint in place of missing content: on screen only, never printed. */
const Empty = ({ children }: { children: ReactNode }) => <span className="doc-muted italic print:hidden">{children}</span>
