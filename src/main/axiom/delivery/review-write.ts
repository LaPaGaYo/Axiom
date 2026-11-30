import { z } from 'zod'
import type { HostedReviewCreationProvider } from '../../../shared/hosted-review-creation-providers'
import type { DeliveryInput } from '../approval/delivery-check'
import { latestDeliveryApproval } from '../approval/delivery-approval'
import { missionFinalization } from '../read-models/finalization-reads'
import { audit, type ControllerContext } from '../mission-controller/controller-context'
import { projectMission } from '../mission-controller/mission-lifecycle'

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
  if (input.result && !opened) {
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
  return { mission: projectMission(ctx, mission.id), approval, record, opened }
}
