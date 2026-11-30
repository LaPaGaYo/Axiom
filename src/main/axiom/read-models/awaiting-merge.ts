import { z } from 'zod'
import type { WaitingContext } from './waiting-context'
import type { AxiomStore } from '../db/axiom-store'
import { latestDeliveryApproval } from '../approval/delivery-approval'
import { DELIVERY_CONSUMED_EVENT } from '../approval/delivery-consumption'
import { REVIEW_OPENED_EVENT, REVIEW_UNAVAILABLE_EVENT } from '../delivery/review-write'

const Destination = z.object({ remote: z.string(), branch: z.string(), to: z.string() })
const Review = z.object({
  approvalId: z.string(),
  provider: z.string().optional().catch(undefined),
  verified: z.boolean().optional().catch(undefined),
  number: z.number().int().positive().optional().catch(undefined),
  url: z
    .string()
    .regex(/^https?:\/\/[A-Za-z0-9.-]+(?::[0-9]+)?\/\S*$/)
    .optional()
    .catch(undefined),
  reason: z
    .string()
    .regex(/^[a-z_]{1,40}$/)
    .catch('unknown'),
  remedy: z
    .string()
    .regex(/^[A-Za-z0-9 _>-]{1,80}$/)
    .optional()
    .catch(undefined)
})

function reviewSummary(store: AxiomStore, missionId: string, approvalId?: string) {
  if (!approvalId) {
    return ''
  }
  const event = store.getLatestReadModelAudit({
    missionId,
    objectKind: 'mission',
    objectId: missionId,
    events: [REVIEW_OPENED_EVENT, REVIEW_UNAVAILABLE_EVENT]
  })
  const row = Review.safeParse(event?.after).data
  if (!row || row.approvalId !== approvalId) {
    return ''
  }
  const label = row.provider === 'gitlab' ? 'merge request' : 'pull request'
  if (event?.event === REVIEW_OPENED_EVENT) {
    return ` A ${label}${row.number ? ` #${row.number}` : ''} is open${row.url ? ` at ${row.url}` : ''}${row.verified === false ? ' (on a hosting platform Axiom has not verified)' : ''}.`
  }
  return ` No ${label} was opened (${row.reason}).${row.remedy ? ` ${row.remedy}.` : ''} Delivering again with the same approval retries it; it can also be opened by hand on the hosting platform.`
}

export function awaitingMerge(store: AxiomStore, mission: WaitingContext['mission']) {
  const approval = latestDeliveryApproval(store, mission.id)
  const event =
    approval?.status === 'CONSUMED'
      ? store.getLatestReadModelAudit({
          missionId: mission.id,
          objectKind: 'approval',
          objectId: approval.id,
          events: [DELIVERY_CONSUMED_EVENT]
        })
      : undefined
  const destination = Destination.safeParse(event?.after).data
  const review = reviewSummary(
    store,
    mission.id,
    approval?.status === 'CONSUMED' ? approval.id : undefined
  )
  return {
    reason: 'awaiting_merge',
    since: approval?.executedAt ?? mission.updatedAt,
    summary:
      (destination
        ? `The integration branch was pushed as ${destination.remote}/${destination.branch} at ${destination.to.slice(0, 7)} and waits to be merged on the hosting platform.`
        : 'The integration branch was pushed and waits to be merged on the hosting platform.') +
      review
  }
}
