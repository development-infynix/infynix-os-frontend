import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/Button'
import { Loader } from '@/components/Loader'
import { CLIENT_IMPORTS, type ImportRecord, type ImportSubject } from '@/lib/imports'
import { ClientImportCard } from './ClientImportCard'
import { ImportsEmpty } from './ImportsEmpty'

/** The Imports tab: one card per import, opening its records in the first tab. */
export function ClientImportsPanel({
  onViewRows,
  onImport,
  onMoveToCrm,
  subject = CLIENT_IMPORTS,
}: {
  onViewRows: (item: ImportRecord) => void
  /** Move an import's records to a pipeline; absent without Pipeline access. */
  onMoveToCrm?: (item: ImportRecord, ids: string[]) => void
  /** Clients (default) or companies. */
  subject?: ImportSubject
  /** Opens the spreadsheet import, from the empty state's drawing. */
  onImport?: () => void
}) {
  const { data, isPending, isError, refetch } = useQuery(subject.importsQuery())

  return (
    <div className="flex flex-1 flex-col">
      {isPending ? (
        <div className="grid min-h-64 flex-1 place-items-center">
          <Loader label="Loading imports" />
        </div>
      ) : isError ? (
        <div className="grid min-h-64 flex-1 place-items-center px-4 text-center">
          <div>
            <p className="text-body text-ink-2">Couldn’t load your imports.</p>
            <Button size="sm" variant="secondary" className="mt-3" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        </div>
      ) : !data.length ? (
        <ImportsEmpty
          onImport={onImport}
          label={`Import ${subject.many} from a spreadsheet`}
          description={
            subject.kind === 'company'
              ? 'Import a spreadsheet of companies and every batch lands here, with a record of the rows it added and skipped.'
              : undefined
          }
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((item) => (
            <ClientImportCard
              key={item.id}
              item={item}
              subject={subject}
              onViewRows={onViewRows}
              onMoveToCrm={onMoveToCrm}
            />
          ))}
        </ul>
      )}
    </div>
  )
}
