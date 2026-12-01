import { z } from 'zod'
import type { WaitingContext } from './waiting-context'
import type { AxiomStore } from '../db/axiom-store'
import { latestDeliveryApproval } from '../approval/delivery-approval'
import { DELIVERY_CONSUMED_EVENT } from '../approval/delivery-consumption'
import { REVIEW_OPENED_EVENT, REVIEW_UNAVAILABLE_EVENT } from '../delivery/review-write'
import {
  REVIEW_OBSERVED_EVENT,
  REVIEW_UNREADABLE_EVENT,
  ReviewFields,
  ReviewState
} from '../delivery/review-observation'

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

const ObservationIdentity = z.object({
  approvalId: z.string(),
  number: z.number().int().positive()
})
const Observed = ReviewFields.extend({
  ...ObservationIdentity.shape,
  state: ReviewState.or(z.literal('gone'))
})
const Unreadable = ObservationIdentity.extend({
  reason: z.enum(['not_signed_in', 'unreadable']),
  remedy: Review.shape.remedy
})

function observedSummary(
  store: AxiomStore,
  missionId: string,
  row: z.infer<typeof Review>,
  label: string
) {
  const event = store.getLatestReadModelAudit({
    missionId,
    objectKind: 'mission',
    objectId: missionId,
    events: [REVIEW_OBSERVED_EVENT, REVIEW_UNREADABLE_EVENT]
  })
  const observation =
    event?.event === REVIEW_OBSERVED_EVENT
      ? Observed.safeParse(event.after).data
      : Unreadable.safeParse(event?.after).data
  if (
    !observation ||
    observation.approvalId !== row.approvalId ||
    observation.number !== row.number
  ) {
    return
  }
  const note = row.verified === false ? ' (on a hosting platform Axiom has not verified)' : ''
  const number = ` #${row.number}${row.url ? '' : note}`
  const location = row.url ? ` at ${row.url}${note}` : ''
  const opened = ` A ${label}${number} is open${location}.`
  if ('reason' in observation) {
    return `${opened} Its state could not be read (${observation.reason}).${observation.remedy ? ` ${observation.remedy}.` : ''}`
  }
  if (observation.state === 'gone') {
    return ` The ${label} #${row.number} is no longer what the hosting platform shows for this branch. Check the branch there, or cancel the Mission.`
  }
  if (observation.state === 'closed') {
    return ` The ${label}${number}${location} was closed without being merged. Reopen it on the hosting platform, or cancel the Mission.`
  }
  if (observation.state === 'merged') {
    return ` The ${label}${number}${location} is merged.`
  }
  let summary =
    observation.state === 'draft' ? ` A ${label}${number} is a draft${location}.` : opened
  if (observation.checks === 'pending') {
    summary += ' Its checks are still running.'
  }
  if (observation.checks === 'success') {
    summary += ' Its checks passed.'
  }
  if (observation.checks === 'failure') {
    summary += ' Its checks failed.'
  }
  if (observation.reviewDecision === 'APPROVED') {
    summary += ' It is approved.'
  }
  if (observation.reviewDecision === 'CHANGES_REQUESTED') {
    summary += ' A reviewer requested changes.'
  }
  if (observation.reviewDecision === 'REVIEW_REQUIRED') {
    summary += ' A review is still required.'
  }
  if (observation.mergeable === 'CONFLICTING') {
    summary += ' It conflicts with the target branch.'
  }
  if (
    observation.checks === 'failure' ||
    observation.reviewDecision === 'CHANGES_REQUESTED' ||
    observation.mergeable === 'CONFLICTING'
  ) {
    summary += ' Resolve this on the hosting platform, or cancel the Mission.'
  }
  return summary
}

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
    const observed = observedSummary(store, missionId, row, label)
    if (observed) {
      return observed
    }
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
