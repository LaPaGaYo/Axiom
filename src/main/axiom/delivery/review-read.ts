import { getForgeProviderById } from '../../source-control/forge-provider'
import {
  isProviderAuthenticated,
  reviewCopy
} from '../../source-control/hosted-review-creation-provider'
import type { DeliveryInput } from '../approval/delivery-check'
import { integrationRepository } from '../integration/integration-head'
import { integrationHeadRef, type IntegrationRuntime } from '../integration/integration-scratch'
import { recordReviewResult } from './review-step'
import type { recordReview, ReviewWrite } from './review-write'
import {
  REVIEW_OBSERVED_EVENT,
  REVIEW_UNREADABLE_EVENT,
  ReviewFields,
  type ReviewObservation
} from './review-observation'

export async function readDeliveryReview(
  runtime: IntegrationRuntime,
  write: (input: ReviewWrite) => ReturnType<typeof recordReview>,
  input: DeliveryInput
): Promise<void> {
  let checked: ReturnType<typeof recordReview>
  try {
    checked = write(input)
  } catch {
    return
  }
  const review = checked?.opened ? checked.review : undefined
  if (!checked || !review?.number) {
    return
  }
  const { provider, number } = review
  let result: ReviewObservation
  try {
    const repoPath = await integrationRepository(runtime, checked.mission)
    if (!(await isProviderAuthenticated(provider, repoPath, 'local'))) {
      result = {
        event: REVIEW_UNREADABLE_EVENT,
        after: {
          provider,
          number,
          reason: 'not_signed_in',
          remedy: reviewCopy(provider).authInstruction
        }
      }
    } else {
      const answer = await getForgeProviderById(provider).getReviewForBranch({
        repoPath,
        executionHostId: 'local',
        branch: integrationHeadRef(input.missionId).slice('refs/heads/'.length),
        linkedReviewNumber: number
      })
      const fields =
        !answer || answer.number !== number
          ? { state: 'gone' as const }
          : ReviewFields.parse({
              state: answer.state,
              checks: answer.status,
              reviewDecision: answer.reviewDecision,
              mergeable: answer.mergeable,
              headSha: answer.headSha
            })
      result = { event: REVIEW_OBSERVED_EVENT, after: { provider, number, ...fields } }
    }
  } catch {
    result = { event: REVIEW_UNREADABLE_EVENT, after: { provider, number, reason: 'unreadable' } }
  }
  recordReviewResult(write, input, result)
}
