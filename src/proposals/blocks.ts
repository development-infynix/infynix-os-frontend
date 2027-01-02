import {
  AlignLeft, CreditCard, Heading, Image, IndianRupee, LayoutGrid, List, ListOrdered, MessageSquareQuote, Minus,
  Signature, Table2, TableProperties, type LucideIcon,
} from 'lucide-react'
import type { BlockData, BlockType, ProposalBlock, ProposalItem, ProposalPage } from '@/lib/proposals'

/**
 * One field of a block's form. `list` is a text box with one entry per line;
 * `pairs` and `rows` are small cards; `group` and `groups` pick from the
 * groups used in Pricing.
 */
export type BlockField =
  | { key: string; label: string; type: 'text'; max: number; placeholder?: string }
  | { key: string; label: string; type: 'area' | 'list'; max: number; hint?: string }
  | { key: string; label: string; type: 'pairs' | 'rows'; entry: string; max: number }
  | { key: string; label: string; type: 'choice'; options: { value: number | string; label: string }[] }
  | { key: string; label: string; type: 'number'; min: number; max: number }
  | { key: string; label: string; type: 'switch' | 'group' | 'groups' | 'image' }

interface BlockSpec<T extends BlockType> {
  label: string
  help: string
  icon: LucideIcon
  /** A new block's contents: a fresh copy each time. */
  make: () => BlockData[T]
  fields: BlockField[]
}

const title: BlockField = { key: 'title', label: 'Title', type: 'text', max: 200 }

/** The 13 block types, in the order the Add menu shows them. */
export const BLOCKS: { [T in BlockType]: BlockSpec<T> } = {
  hero: {
    label: 'Heading', help: 'A page’s big title', icon: Heading,
    make: () => ({ eyebrow: '', heading: 'New heading', accent: '', subheading: '' }),
    fields: [
      { key: 'eyebrow', label: 'Small line above', type: 'text', max: 120 },
      { key: 'heading', label: 'Heading', type: 'text', max: 200 },
      { key: 'accent', label: 'Coloured words after it', type: 'text', max: 200 },
      { key: 'subheading', label: 'Line below', type: 'area', max: 500 },
    ],
  },
  richText: {
    label: 'Text', help: 'Paragraphs', icon: AlignLeft,
    make: () => ({ text: '' }),
    fields: [{ key: 'text', label: 'Text', type: 'area', max: 8000, hint: 'Leave an empty line between paragraphs. **Two stars** make words bold.' }],
  },
  bulletList: {
    label: 'Bullet list', help: 'Goals, inclusions, points', icon: List,
    make: () => ({ title: '', items: [], columns: 1 }),
    fields: [
      title,
      { key: 'items', label: 'Points', type: 'list', max: 40, hint: 'One per line.' },
      { key: 'columns', label: 'Columns', type: 'choice', options: [{ value: 1, label: 'One' }, { value: 2, label: 'Two' }] },
    ],
  },
  cardGrid: {
    label: 'Cards', help: 'Deliverables side by side', icon: LayoutGrid,
    make: () => ({ title: '', items: [{ title: '', desc: '' }, { title: '', desc: '' }], columns: 2 }),
    fields: [
      title,
      { key: 'items', label: 'Cards', type: 'pairs', entry: 'card', max: 24 },
      { key: 'columns', label: 'Across', type: 'choice', options: [{ value: 2, label: 'Two' }, { value: 3, label: 'Three' }] },
    ],
  },
  steps: {
    label: 'Steps', help: 'A timeline or process', icon: ListOrdered,
    make: () => ({ title: '', items: [{ title: '', desc: '' }] }),
    fields: [title, { key: 'items', label: 'Steps', type: 'pairs', entry: 'step', max: 24 }],
  },
  keyValueTable: {
    label: 'Details table', help: 'Labels and values', icon: TableProperties,
    make: () => ({ title: '', rows: [{ label: '', value: '' }] }),
    fields: [title, { key: 'rows', label: 'Rows', type: 'rows', entry: 'row', max: 40 }],
  },
  callout: {
    label: 'Callout', help: 'One highlighted note', icon: MessageSquareQuote,
    make: () => ({ text: '' }),
    fields: [{ key: 'text', label: 'Text', type: 'area', max: 1000 }],
  },
  priceBox: {
    label: 'Price box', help: 'One big total', icon: IndianRupee,
    make: () => ({ label: 'Total', note: '', group: '' }),
    fields: [
      { key: 'label', label: 'Label', type: 'text', max: 200 },
      { key: 'group', label: 'Total of', type: 'group' },
      { key: 'note', label: 'Note', type: 'area', max: 500 },
    ],
  },
  pricingTable: {
    label: 'Pricing table', help: 'The items from Pricing', icon: Table2,
    make: () => ({ title: '', groups: [], note: '' }),
    fields: [title, { key: 'groups', label: 'Items shown', type: 'groups' }, { key: 'note', label: 'Note', type: 'area', max: 1000 }],
  },
  bankDetails: {
    label: 'Bank details', help: 'Where to pay', icon: CreditCard,
    make: () => ({ title: 'Bank details', accountName: '', accountNumber: '', ifsc: '', bank: '', upi: '' }),
    fields: [
      title,
      { key: 'accountName', label: 'Account name', type: 'text', max: 160 },
      { key: 'accountNumber', label: 'Account number', type: 'text', max: 40 },
      { key: 'ifsc', label: 'IFSC', type: 'text', max: 20 },
      { key: 'bank', label: 'Bank and branch', type: 'text', max: 160 },
      { key: 'upi', label: 'UPI ID', type: 'text', max: 100 },
    ],
  },
  image: {
    label: 'Image', help: 'A photo or mock-up', icon: Image,
    make: () => ({ key: null, caption: '', heightMm: 80, fit: 'cover' }),
    fields: [
      { key: 'key', label: 'Image', type: 'image' },
      { key: 'heightMm', label: 'Height (mm)', type: 'number', min: 20, max: 240 },
      { key: 'fit', label: 'Fit', type: 'choice', options: [{ value: 'cover', label: 'Fill' }, { value: 'contain', label: 'Whole image' }] },
      { key: 'caption', label: 'Caption', type: 'text', max: 300 },
    ],
  },
  divider: {
    label: 'Divider', help: 'A line or a gap', icon: Minus,
    make: () => ({ spacingMm: 4, line: true }),
    fields: [
      { key: 'line', label: 'Show a line', type: 'switch' },
      { key: 'spacingMm', label: 'Space around it (mm)', type: 'number', min: 0, max: 40 },
    ],
  },
  closingStatement: {
    label: 'Closing', help: 'Thanks, signature and seal', icon: Signature,
    make: () => ({ line1: 'We look forward to working with you.', line2: '' }),
    fields: [
      { key: 'line1', label: 'First line', type: 'text', max: 300 },
      { key: 'line2', label: 'Second line', type: 'text', max: 300 },
    ],
  },
}

export const BLOCK_TYPES = Object.keys(BLOCKS) as BlockType[]

export const newId = () => crypto.randomUUID()

export const newBlock = (type: BlockType) =>
  ({ id: newId(), type, hidden: false, data: BLOCKS[type].make() }) as ProposalBlock

export const newPage = (): ProposalPage => ({ id: newId(), title: 'New page', hidden: false, blocks: [newBlock('hero')] })

export const newItem = (taxPct: number): ProposalItem => ({
  id: newId(), name: '', description: '', group: '', qty: 1, unitPrice: 0, discountPct: 0, taxPct, recurrence: 'one_time',
})

/** What a block's row shows beside its type: its first words. */
export function blockSummary(block: ProposalBlock): string {
  const data = block.data as Record<string, unknown>
  for (const key of ['heading', 'title', 'text', 'label', 'line1', 'caption']) {
    if (typeof data[key] === 'string' && data[key].trim()) return data[key].trim()
  }
  const first = (data.items as unknown[] | undefined)?.[0]
  return typeof first === 'string' ? first : ((first as { title?: string } | undefined)?.title ?? '')
}

/** The groups named on items, in order. */
export const groupsOf = (items: ProposalItem[]) => [...new Set(items.map((item) => item.group.trim()).filter(Boolean))]

/** Price and pricing blocks that name a group no item has: they'd print nothing. */
export const missingGroups = (pages: ProposalPage[], items: ProposalItem[]) => {
  const known = new Set(groupsOf(items))
  const used = pages.filter((p) => !p.hidden).flatMap((page) =>
    page.blocks.filter((b) => !b.hidden).flatMap((block) =>
      block.type === 'priceBox' ? [block.data.group] : block.type === 'pricingTable' ? block.data.groups : [],
    ),
  )
  return [...new Set(used.filter((group) => group && !known.has(group)))]
}
