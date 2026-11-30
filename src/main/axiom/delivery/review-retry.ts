import type { DeliveryInput } from '../approval/delivery-check'
import { integrationRepository } from '../integration/integration-head'
import type { IntegrationRuntime } from '../integration/integration-scratch'
import { resolveTargetRemote } from '../integration/target-remote'
import { openDeliveryReview, recordReviewResult } from './review-step'
import type { ReviewArtifacts } from './review-report'
import { REVIEW_UNAVAILABLE_EVENT, type recordReview, type ReviewWrite } from './review-write'

export async function retryDeliveryReview(
  runtime: IntegrationRuntime,
  write: (input: ReviewWrite) => unknown,
  artifacts: ReviewArtifacts,
  input: DeliveryInput,
  checked: NonNullable<ReturnType<typeof recordReview>>
) {
  try {
    const repoPath = await integrationRepository(runtime, checked.mission)
    const target = await resolveTargetRemote(repoPath, checked.record.targetBranch)
    if (!target || target.ref !== checked.record.targetRef) {
      recordReviewResult(write, input, {
        event: REVIEW_UNAVAILABLE_EVENT,
        after: { reason: 'target_remote_changed' }
      })
      return
    }
    if (!checked.record.integrationHead) {
      throw new Error('unknown')
    }
    await openDeliveryReview({
      write,
      artifacts,
      input,
      repoPath,
      target,
      record: checked.record,
      integrationHead: checked.record.integrationHead
    })
  } catch {
    recordReviewResult(write, input, {
      event: REVIEW_UNAVAILABLE_EVENT,
      after: { reason: 'unknown' }
    })
  }
}
