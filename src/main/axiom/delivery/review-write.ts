import { z } from 'zod'
import { isDeepStrictEqual } from 'node:util'
import { supportsHostedReviewCreation } from '../../../shared/hosted-review-creation-providers'
import type { HostedReviewCreationProvider } from '../../../shared/hosted-review-creation-providers'
import type { DeliveryInput } from '../approval/delivery-check'
import { latestDeliveryApproval } from '../approval/delivery-approval'
import { missionFinalization } from '../read-models/finalization-reads'
import { audit, type ControllerContext } from '../mission-controller/controller-context'
import { projectMission } from '../mission-controller/mission-lifecycle'
import {
  REVIEW_OBSERVED_EVENT,
  REVIEW_UNREADABLE_EVENT,
  type ReviewObservation
} from './review-observation'

export const REVIEW_OPENED_EVENT = 'mission.review_opened'
export const REVIEW_UNAVAILABLE_EVENT = 'mission.review_unavailable'
export type ReviewReason =
  | 'remote_not_origin'
  | 'unsupported_host'
  | 'report_unreadable'
  | 'not_signed_in'
  | 'validation'
  | 'unknown_completion'
  | 'target_remote_changed'
  | 'unknown'
export type ReviewUnavailable = {
  reason: ReviewReason
  provider?: HostedReviewCreationProvider
  remedy?: string
}
export type ReviewResult =
  | ReviewObservation
  | { event: typeof REVIEW_UNAVAILABLE_EVENT; after: ReviewUnavailable }
  | {
      event: typeof REVIEW_OPENED_EVENT
      after: {
        provider: HostedReviewCreationProvider
        verified: boolean
        number?: number
        url?: string
        head: string
        base: string
        reused: boolean
        bodySha256: string
        redacted: boolean
      }
    }
export type ReviewWrite = DeliveryInput & { result?: ReviewResult }

export function recordReview(ctx: ControllerContext, input: ReviewWrite) {
  const mission = ctx.store.getMission(input.missionId)
  if (mission?.status !== 'AWAITING_MERGE') {
    return
  }
  const approval = latestDeliveryApproval(ctx.store, mission.id)
  if (
    approval?.id !== input.approvalId ||
    approval.status !== 'CONSUMED' ||
    approval.outcome !== 'pushed'
  ) {
    return
  }
  const record = missionFinalization(ctx.store, mission.id)
  if (record?.outcome !== 'ready' || record.reportSha256 !== approval.inputsHash) {
    return
  }
  const latest = ctx.store.getLatestReadModelAudit({
    missionId: mission.id,
    objectKind: 'mission',
    objectId: mission.id,
    events: [REVIEW_OPENED_EVENT, REVIEW_UNAVAILABLE_EVENT]
  })
  const opened =
    latest?.event === REVIEW_OPENED_EVENT &&
    z.object({ approvalId: z.string() }).safeParse(latest.after).data?.approvalId === approval.id
  const identity = z
    .object({
      provider: z.string(),
      number: z.number().int().positive().optional().catch(undefined)
    })
    .safeParse(latest?.after).data
  const review =
    opened && identity && supportsHostedReviewCreation(identity.provider)
      ? { provider: identity.provider, number: identity.number }
      : undefined
  const result = input.result
  let writeResult = !opened
  if (result?.event === REVIEW_OBSERVED_EVENT || result?.event === REVIEW_UNREADABLE_EVENT) {
    writeResult = Boolean(
      review?.number &&
      result.after.provider === review.provider &&
      result.after.number === review.number
    )
    if (writeResult) {
      const previous = ctx.store.getLatestReadModelAudit({
        missionId: mission.id,
        objectKind: 'mission',
        objectId: mission.id,
        events: [REVIEW_OBSERVED_EVENT, REVIEW_UNREADABLE_EVENT]
      })
      const previousAfter = z.record(z.string(), z.unknown()).safeParse(previous?.after).data
      if (previousAfter) {
        delete previousAfter.via
      }
      const after = Object.fromEntries(
        Object.entries({ approvalId: approval.id, ...result.after }).filter(
          ([, value]) => value !== undefined
        )
      )
      if (previous?.event === result.event && isDeepStrictEqual(previousAfter, after)) {
        writeResult = false
      }
    }
  }
  if (input.result && writeResult) {
    audit(ctx, {
      missionId: mission.id,
      actor: 'MissionController',
      objectKind: 'mission',
      objectId: mission.id,
      event: input.result.event,
      before: null,
      after: { approvalId: approval.id, ...input.result.after, via: input.via }
    })
  }
  return { mission: projectMission(ctx, mission.id), approval, record, opened, review }
}
