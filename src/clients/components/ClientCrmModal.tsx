import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/components/Button'
import { Loader } from '@/components/Loader'
import { Modal, ModalFooter } from '@/components/Modal'
import { crmPipelinesQuery, subjectNoun } from '@/lib/crm'
import { AddToPipelineProgress } from '@/crm/components/AddToPipelineProgress'
import { NoPipelineIllustration } from '@/crm/components/NoPipelineIllustration'
import { PipelineOption } from '@/crm/components/PipelineOption'
import { useAddToPipeline } from '@/crm/useAddToPipeline'
import type { CrmPipeline, PipelineKind } from '@/crm/types'

interface ClientCrmModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The selected clients (or companies, with `kind` company), in selection order. */
  clientIds: string[]
  /** Companies go into Companies pipelines as opportunities; only those pipelines are offered. */
  kind?: PipelineKind
  /** Called once the run finishes (all chunks sent), so the page can clear its selection. */
  onDone: () => void
}

const number = new Intl.NumberFormat()

/**
 * Clients → CRM: pick a pipeline, then the stage the deals land in, and add
 * the selected clients in chunks of 500 with a progress bar. A failed chunk
 * can be retried; the chunks before it stay added.
 */
export function ClientCrmModal({ open, onOpenChange, clientIds, onDone, kind = 'client' }: ClientCrmModalProps) {
  const pipelinesQuery = useQuery({ ...crmPipelinesQuery(), enabled: open })
  const pipelines = (pipelinesQuery.data ?? []).filter((item) => item.kind === kind)
  const [pipelineId, setPipelineId] = useState<string | null>(null)
  const [stageId, setStageId] = useState<string | null>(null)
  const run = useAddToPipeline({ onDone, origin: kind === 'company' ? 'companies' : 'clients' })
  const one = subjectNoun(kind)
  const many = subjectNoun(kind, true)
  const becomes = kind === 'company' ? 'an opportunity' : 'a deal'

  // Start over each time the modal opens.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setPipelineId(null)
      setStageId(null)
      run.reset()
    }
  }

  const pipeline = pipelines.find((item) => item.id === pipelineId) ?? null
  const stage = pipeline?.stages.find((item) => item.id === stageId) ?? pipeline?.stages[0] ?? null
  const choosing = run.phase === 'idle'
  const running = run.phase === 'running'
  const total = choosing ? clientIds.length : run.total

  function choosePipeline(next: CrmPipeline) {
    setPipelineId(next.id)
    setStageId(next.stages[0]?.id ?? null)
  }

  function start() {
    if (!pipeline || !stage) return
    run.start(clientIds, { pipelineId: pipeline.id, stageId: stage.id })
  }

  const count = number.format(total)
  const where = pipeline && stage ? `${pipeline.name} › ${stage.name}` : ''

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      busy={running}
      bare={run.phase === 'done'}
      title="Add to a pipeline"
      description={
        choosing
          ? clientIds.length === 1
            ? `The selected ${one} becomes ${becomes} in the pipeline you choose.`
            : `${count} selected ${many} become ${kind === 'company' ? 'opportunities' : 'deals'} in the pipeline you choose.`
          : `Adding ${count} ${total === 1 ? one : many} to ${where}.`
      }
    >
      <div className="flex flex-col">
        <div className={`max-h-[min(60vh,30rem)] overflow-y-auto px-5 ${run.phase === 'done' ? 'pt-8 pb-6' : 'pt-5'}`}>
          {choosing ? (
            pipelinesQuery.isPending ? (
              <div className="grid place-items-center py-8">
                <Loader label="Loading pipelines" />
              </div>
            ) : pipelinesQuery.isError ? (
              <div className="py-6 text-center">
                <p className="text-label text-ink-2">Couldn’t load your pipelines.</p>
                <Button size="sm" variant="secondary" className="mt-3" onClick={() => void pipelinesQuery.refetch()}>
                  Try again
                </Button>
              </div>
            ) : pipelines.length === 0 ? (
              <div className="px-4 pt-2 pb-5 text-center">
                <NoPipelineIllustration kind={kind} />
                <h3 className="mt-3 text-body font-semibold text-ink">
                  {(pipelinesQuery.data ?? []).length
                    ? `No ${kind === 'company' ? 'Opportunities' : 'Clients'} pipeline`
                    : 'No pipelines yet'}
                </h3>
                <p className="mt-1 text-label text-ink-3">Ask an owner or manager for one.</p>
              </div>
            ) : (
              <div role="radiogroup" aria-label="Pipeline" className="flex flex-col gap-3 pb-1">
                {pipelines.map((item) => (
                  <PipelineOption
                    key={item.id}
                    pipeline={item}
                    selected={item.id === pipelineId}
                    stageId={item.id === pipelineId ? (stage?.id ?? null) : null}
                    onSelect={() => choosePipeline(item)}
                    onSelectStage={setStageId}
                  />
                ))}
              </div>
            )
          ) : (
            <AddToPipelineProgress run={run} where={where} kind={kind} onDone={() => onOpenChange(false)} />
          )}
        </div>

        {run.phase !== 'done' && (
        <ModalFooter>
          {choosing ? (
            <>
              <Button variant="secondary" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={start} disabled={!pipeline || !stage || !clientIds.length}>
                Add to pipeline
              </Button>
            </>
          ) : run.phase === 'failed' ? (
            <>
              <Button variant="secondary" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              <Button variant="primary" onClick={run.retry}>
                Try again
              </Button>
            </>
          ) : (
            <Button variant="primary" onClick={() => onOpenChange(false)} loading={running}>
              {running ? 'Adding…' : 'Done'}
            </Button>
          )}
        </ModalFooter>
        )}
      </div>
    </Modal>
  )
}
