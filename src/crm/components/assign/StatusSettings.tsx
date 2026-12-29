import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Minus, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { FormError } from '@/components/FormField'
import { ApiError } from '@/lib/api'
import { CRM_KEY, crmAssignmentKey, crmPipelinesQuery, saveCrmStatusSettings, type AssignmentOverview } from '@/lib/crm'
import { STATUS_CHOICES, choiceFits } from '@/lib/dealStatus'
import type { DealStatusChoice } from '../../types'

const HELP: Record<DealStatusChoice, string> = {
  active: 'Back to working on it',
  on_hold: 'Pause it on purpose',
  qualified: 'Mark it a real opportunity',
  won: 'Close it as won',
  lost: 'Close it as lost, saying why',
  disqualified: 'Rule it out, saying why',
  reopen: 'Bring back a won, lost or disqualified deal',
}

/**
 * Under the Methods in Deal assign (backend docs/crm-statuses.md):
 * **Stale**, after how many quiet days a deal shows Stale, and **Deal
 * permissions**, which statuses a deal's assignee may choose by hand (all on
 * by default). The Owner can always choose any.
 */
export function StatusSettings({
  pipelineId,
  data,
  canManage,
}: {
  pipelineId: string
  data: AssignmentOverview
  canManage: boolean
}) {
  const queryClient = useQueryClient()
  const pipelines = useQuery(crmPipelinesQuery())
  const kind = pipelines.data?.find((p) => p.id === pipelineId)?.kind
  const [saving, setSaving] = useState<'stale' | DealStatusChoice | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [staleOn, setStaleOn] = useState(data.staleDays !== null)
  const [days, setDays] = useState(String(data.staleDays ?? 14))
  // Someone else changed it: show theirs (our own saves already match).
  useEffect(() => {
    setStaleOn(data.staleDays !== null)
    if (data.staleDays !== null) setDays(String(data.staleDays))
  }, [data.staleDays])

  async function save(
    what: 'stale' | DealStatusChoice,
    permissions: AssignmentOverview['statusPermissions'],
    staleDays: number | null,
  ) {
    setSaving(what)
    setError(null)
    try {
      const next = await saveCrmStatusSettings(pipelineId, permissions, staleDays)
      queryClient.setQueryData(crmAssignmentKey(pipelineId), next)
      // The board's Stale marks and everyone's pickers read these too.
      await queryClient.invalidateQueries({ queryKey: CRM_KEY })
    } catch (caught) {
      setError(caught instanceof ApiError && caught.status !== 500 ? caught.message : 'Couldn’t save. Try again.')
    } finally {
      setSaving(null)
    }
  }

  const dayCount = Number(days)
  const daysValid = Number.isInteger(dayCount) && dayCount >= 1 && dayCount <= 365

  // No Save button: the days save shortly after the last change, like the switches.
  const saveStale = useRef(save)
  saveStale.current = save
  useEffect(() => {
    if (!canManage || !staleOn || data.staleDays === null || !daysValid || dayCount === data.staleDays) return
    const timer = setTimeout(() => void saveStale.current('stale', data.statusPermissions, dayCount), 600)
    return () => clearTimeout(timer)
  }, [canManage, staleOn, daysValid, dayCount, data.staleDays, data.statusPermissions])

  return (
    <>
      <section aria-label="Stale" className="card-3d rounded-xl p-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-body font-semibold text-ink">Stale</h3>
            <p className="mt-0.5 text-label text-ink-2">
              Show <span className="font-medium text-ink">Stale</span> on open deals with no activity for a while.
            </p>
          </div>
          <Switch
            checked={staleOn}
            label="Mark quiet deals Stale"
            disabled={!canManage || saving !== null}
            onChange={(next) => {
              setStaleOn(next)
              // Saves straight away: on with the days shown (14 unless changed), or off.
              void save('stale', data.statusPermissions, next ? (daysValid ? dayCount : 14) : null)
            }}
          />
        </div>
        {staleOn && (
          <form
            noValidate
            onSubmit={(event) => event.preventDefault()}
            className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line pt-3"
          >
            <div className="min-w-0 flex-1">
              <label htmlFor={`stale-days-${pipelineId}`} className="block text-label font-medium text-ink">
                Mark stale after
              </label>
              <p aria-live="polite" className="text-caption text-ink-3">
                Days with no activity{saving === 'stale' ? ' · Saving…' : ''}
              </p>
            </div>
            <div className="ml-auto flex items-center">
              <div
                className={`flex h-9 items-center rounded-lg bg-surface ring-1 ${
                  daysValid ? 'ring-line-strong' : 'ring-danger'
                } focus-within:ring-2 focus-within:ring-secondary`}
              >
                <button
                  type="button"
                  aria-label="One day fewer"
                  disabled={!canManage || !daysValid || dayCount <= 1}
                  onClick={() => setDays(String(dayCount - 1))}
                  className="grid h-full w-8 place-items-center rounded-l-lg text-ink-3 hover:bg-surface-hover hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent"
                >
                  <Minus size={14} strokeWidth={2.25} aria-hidden />
                </button>
                <div className="flex items-baseline gap-1 border-x border-line px-2">
                  <input
                    id={`stale-days-${pipelineId}`}
                    type="text"
                    inputMode="numeric"
                    maxLength={3}
                    value={days}
                    onChange={(event) => setDays(event.target.value.replace(/\D/g, ''))}
                    disabled={!canManage}
                    aria-invalid={!daysValid}
                    aria-describedby={daysValid ? undefined : `stale-days-error-${pipelineId}`}
                    className="w-8 bg-transparent text-right text-body font-semibold text-ink tabular-nums outline-none"
                  />
                  <span className="text-label text-ink-3">days</span>
                </div>
                <button
                  type="button"
                  aria-label="One day more"
                  disabled={!canManage || (daysValid && dayCount >= 365)}
                  onClick={() => setDays(String(daysValid ? dayCount + 1 : 1))}
                  className="grid h-full w-8 place-items-center rounded-r-lg text-ink-3 hover:bg-surface-hover hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent"
                >
                  <Plus size={14} strokeWidth={2.25} aria-hidden />
                </button>
              </div>
            </div>
            {!daysValid && (
              <p id={`stale-days-error-${pipelineId}`} className="w-full text-caption text-danger">
                Use 1 to 365 days.
              </p>
            )}
          </form>
        )}
      </section>

      <section aria-label="Deal permissions" className="card-3d rounded-xl">
        <div className="p-4 pb-2">
          <h3 className="text-body font-semibold text-ink">Deal permissions</h3>
          <p className="mt-0.5 text-label text-ink-2">
            Statuses a deal’s assignee can choose. The Owner can always choose any.
          </p>
        </div>
        <ul className="divide-y divide-line border-t border-line">
          {STATUS_CHOICES.filter((choice) => choiceFits(choice.value, kind)).map((choice) => {
            const on = data.statusPermissions[choice.value] !== false
            return (
              <li key={choice.value} className="flex items-center gap-3 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-body text-ink">{choice.label}</p>
                  <p className="text-caption text-ink-3">{HELP[choice.value]}</p>
                </div>
                <Switch
                  checked={on}
                  label={`Assignees can choose ${choice.label}`}
                  disabled={!canManage || saving !== null}
                  busy={saving === choice.value}
                  onChange={(next) =>
                    void save(choice.value, { ...data.statusPermissions, [choice.value]: next }, data.staleDays)
                  }
                />
              </li>
            )
          })}
        </ul>
      </section>
      {error && <FormError message={error} />}
    </>
  )
}

/** An on/off switch: green when on. */
function Switch({
  checked,
  label,
  disabled,
  busy = false,
  onChange,
}: {
  checked: boolean
  label: string
  disabled?: boolean
  busy?: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-busy={busy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors duration-press disabled:cursor-not-allowed ${
        checked ? 'bg-secondary' : 'bg-line-strong'
      } ${disabled && !busy ? 'opacity-60' : ''} ${busy ? 'animate-pulse' : ''}`}
    >
      <span
        aria-hidden
        className={`absolute top-0.5 left-0.5 size-4 rounded-full bg-surface shadow-sm transition-transform duration-press motion-reduce:transition-none ${
          checked ? 'translate-x-4' : ''
        }`}
      />
    </button>
  )
}
