import type { PipelineKind } from './types'

export type PipelineTemplateKey = 'sales' | 'clients' | 'opportunities'

export interface PipelineTemplate {
  key: PipelineTemplateKey
  name: string
  description: string
  stages: string[]
  /** Opportunities pipelines hold companies; the others hold clients. Fixed once the pipeline has deals. */
  kind: PipelineKind
}

/**
 * Starting boards for the create-pipeline wizard. Sales mirrors the backend's
 * default board; Clients follows the client lifecycle instead of a sale;
 * Opportunities is a B2B sale to companies (backend docs/pipeline-module.md Part 7).
 */
export const PIPELINE_TEMPLATES: PipelineTemplate[] = [
  {
    key: 'sales',
    name: 'Sales',
    description: 'Track a lead from first contact through negotiation to won or lost.',
    stages: ['Lead In', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'],
    kind: 'client',
  },
  {
    key: 'clients',
    name: 'Clients',
    description: 'Follow a client from onboarding to an active, healthy relationship.',
    stages: ['New', 'Onboarding', 'Active', 'At Risk', 'Churned'],
    kind: 'client',
  },
  {
    key: 'opportunities',
    name: 'Opportunities',
    description: 'Win business from companies: from first meeting to a signed deal.',
    stages: ['Prospect', 'Discovery', 'Proposal', 'Negotiation', 'Won', 'Lost'],
    kind: 'company',
  },
]

export function templateFor(key: PipelineTemplateKey): PipelineTemplate {
  return PIPELINE_TEMPLATES.find((template) => template.key === key) ?? PIPELINE_TEMPLATES[0]
}
