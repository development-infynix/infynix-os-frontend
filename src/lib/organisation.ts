import { queryOptions } from '@tanstack/react-query'
import { api, apiUpload } from './api'

/** Admin › Manage › Organisation (backend docs/organisation-plan.md). */
export interface Organisation {
  name: string
  gstin: string | null
  /** Starts invoice, receipt and payment numbers: INF → INF-0001. Stored without the hyphen. */
  docPrefix: string | null
  address: string | null
  pinCode: string | null
  /** GST state code: 32 is Kerala. */
  stateCode: string
  stateName: string
  /** A short-lived signed link to the logo. */
  logo: { url: string; name: string; size: number; contentType: string } | null
  /** Seals in use, oldest first: the one source quotes, proposals and invoices take them from. */
  seals: OrganisationImage[]
  /** Authorised signatures in use, oldest first. */
  signatures: OrganisationImage[]
  updatedAt: string | null
}

export type OrganisationImageKind = 'seal' | 'signature'

/** A seal or signature: its file as a short-lived signed link. */
export interface OrganisationImage {
  id: string
  title: string
  url: string
  name: string
  size: number
  contentType: string
  createdAt: string
}

export type OrganisationInput = Pick<Organisation, 'name' | 'gstin' | 'docPrefix' | 'address' | 'pinCode' | 'stateCode'>

export const ORGANISATION_KEY = ['organisation'] as const

export const organisationQuery = () =>
  queryOptions({ queryKey: ORGANISATION_KEY, queryFn: () => api<Organisation>('/organisation') })

export const updateOrganisation = (input: OrganisationInput) =>
  api<Organisation>('/organisation', { method: 'PATCH', body: JSON.stringify(input) })

export const uploadOrganisationLogo = (file: File, onProgress?: (fraction: number) => void) =>
  apiUpload<Organisation>('/organisation/logo', file, { onProgress })

export const removeOrganisationLogo = () => api<Organisation>('/organisation/logo', { method: 'DELETE' })

/** Adds a seal or signature with its title; returns the whole organisation. */
export const uploadOrganisationImage = (
  kind: OrganisationImageKind,
  title: string,
  file: File,
  onProgress?: (fraction: number) => void,
) =>
  apiUpload<Organisation>(
    `/organisation/images?${new URLSearchParams({ kind, title }).toString()}`,
    file,
    { onProgress },
  )

export const renameOrganisationImage = (id: string, title: string) =>
  api<Organisation>(`/organisation/images/${id}`, { method: 'PATCH', body: JSON.stringify({ title }) })

/** Takes it out of use. Documents that already printed it keep showing it. */
export const removeOrganisationImage = (id: string) =>
  api<Organisation>(`/organisation/images/${id}`, { method: 'DELETE' })

/** How many seals, and how many signatures, a company can keep. */
export const MAX_ORGANISATION_IMAGES = 10

/** The logo the server takes: PNG, JPEG, WebP or SVG, at most 512 KB. */
export const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
export const MAX_LOGO_BYTES = 512 * 1024

/** GST state codes (the first two digits of a GSTIN), in name order for the picker. Kerala (32) is the default. */
export const INDIAN_STATES: { code: string; name: string }[] = [
  ['35', 'Andaman and Nicobar Islands'],
  ['37', 'Andhra Pradesh'],
  ['12', 'Arunachal Pradesh'],
  ['18', 'Assam'],
  ['10', 'Bihar'],
  ['04', 'Chandigarh'],
  ['22', 'Chhattisgarh'],
  ['26', 'Dadra and Nagar Haveli and Daman and Diu'],
  ['07', 'Delhi'],
  ['30', 'Goa'],
  ['24', 'Gujarat'],
  ['06', 'Haryana'],
  ['02', 'Himachal Pradesh'],
  ['01', 'Jammu and Kashmir'],
  ['20', 'Jharkhand'],
  ['29', 'Karnataka'],
  ['32', 'Kerala'],
  ['38', 'Ladakh'],
  ['31', 'Lakshadweep'],
  ['23', 'Madhya Pradesh'],
  ['27', 'Maharashtra'],
  ['14', 'Manipur'],
  ['17', 'Meghalaya'],
  ['15', 'Mizoram'],
  ['13', 'Nagaland'],
  ['21', 'Odisha'],
  ['34', 'Puducherry'],
  ['03', 'Punjab'],
  ['08', 'Rajasthan'],
  ['11', 'Sikkim'],
  ['33', 'Tamil Nadu'],
  ['36', 'Telangana'],
  ['16', 'Tripura'],
  ['09', 'Uttar Pradesh'],
  ['05', 'Uttarakhand'],
  ['19', 'West Bengal'],
].map(([code, name]) => ({ code, name }))

/**
 * A prefix suggestion from a name: the initials of a few words (Explore Wings
 * → EW), or the first three letters of one (Infynix → INF).
 */
export const suggestPrefix = (name: string) => {
  const words = name.toUpperCase().match(/[A-Z0-9]+/g) ?? []
  const prefix = words.length > 1 ? words.map((word) => word[0]).join('') : (words[0] ?? '').slice(0, 3)
  return prefix.slice(0, 6)
}

/** How a document number will read: INF → INF-0001. */
export const samplePrefixNumber = (prefix: string) => `${prefix}-0001`
