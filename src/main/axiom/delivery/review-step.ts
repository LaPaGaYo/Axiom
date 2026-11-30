import type { MissionFinalization } from '../../../shared/axiom-contract/mission-finalization'
import type { HostedReviewCreationProvider } from '../../../shared/hosted-review-creation-providers'
import { reviewCopy } from '../../source-control/hosted-review-creation-provider'
import { sha256 } from '../artifacts/artifact-store'
import type { DeliveryInput } from '../approval/delivery-check'
import { integrationHeadRef } from '../integration/integration-scratch'
import type { TargetRemote } from '../integration/target-remote'
import { reviewGate } from './review-gate'
import { readReviewReport, type ReviewArtifacts } from './review-report'
import { reviewText, redactReviewText } from './review-text'
import {
  REVIEW_OPENED_EVENT,
  REVIEW_UNAVAILABLE_EVENT,
  type ReviewReason,
  type ReviewResult,
  type ReviewWrite
} from './review-write'

export function recordReviewResult(
  write: (input: ReviewWrite) => unknown,
  input: DeliveryInput,
  result: ReviewResult
) {
  try {
    write({ ...input, result })
  } catch {
    /* A changed Mission cannot undo the completed delivery. */
  }
}
function unavailable(reason: ReviewReason, provider?: HostedReviewCreationProvider): ReviewResult {
  return {
    event: REVIEW_UNAVAILABLE_EVENT,
    after: {
      reason,
      ...(provider ? { provider } : {}),
      ...(reason === 'not_signed_in' && provider
        ? { remedy: reviewCopy(provider).authInstruction }
        : {})
    }
  }
}
function failureReason(code: string): ReviewReason {
  switch (code) {
    case 'auth_required':
      return 'not_signed_in'
    case 'unsupported_provider':
      return 'unsupported_host'
    case 'validation':
      return 'validation'
    case 'unknown_completion':
    case 'timeout':
    case 'already_exists':
      return 'unknown_completion'
    default:
      return 'unknown'
  }
}
function reviewAddress(value: string, host: string) {
  try {
    const url = new URL(value)
    if (
      ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      url.hostname.toLowerCase() === host
    ) {
      return url.href
    }
  } catch {
    /* Untrusted platform output is omitted. */
  }
  return undefined
}
type Step = {
  write: (input: ReviewWrite) => unknown
  artifacts: ReviewArtifacts
  input: DeliveryInput
  repoPath: string
  target: TargetRemote
  record: MissionFinalization
  integrationHead: string
}

export async function openDeliveryReview(step: Step): Promise<void> {
  const { write, artifacts, input, repoPath, target, record, integrationHead } = step
  let provider: HostedReviewCreationProvider | undefined
  let result: ReviewResult
  try {
    const gate = await reviewGate(repoPath, target.remote)
    if (!gate.ok) {
      result = unavailable(gate.reason, gate.provider)
    } else {
      provider = gate.id
      const loaded = await readReviewReport(artifacts, input.missionId, record)
      if (!loaded) {
        result = unavailable('report_unreadable', provider)
      } else if (!gate.provider.createReview) {
        result = unavailable('unsupported_host', provider)
      } else {
        const original = reviewText(loaded.report, loaded.artifactId, loaded.hash)
        const title = redactReviewText(original.title)
        const body = redactReviewText(original.body)
        const answer = await gate.provider.createReview(
          repoPath,
          {
            provider,
            base: target.branch,
            head: integrationHeadRef(input.missionId).slice('refs/heads/'.length),
            title,
            body,
            draft: false,
            useTemplate: false
          },
          'local'
        )
        const review = answer.ok
          ? answer
          : answer.code === 'already_exists'
            ? answer.existingReview
            : undefined
        if (review) {
          const url = reviewAddress(review.url, gate.host)
          result = {
            event: REVIEW_OPENED_EVENT,
            after: {
              provider,
              verified: provider === 'github' && gate.host === 'github.com',
              ...(Number.isInteger(review.number) && (review.number ?? 0) > 0
                ? { number: review.number }
                : {}),
              ...(url ? { url } : {}),
              head: integrationHead,
              base: target.branch,
              reused: !answer.ok,
              bodySha256: sha256(body),
              redacted: title !== original.title || body !== original.body
            }
          }
        } else {
          result = unavailable(answer.ok ? 'unknown' : failureReason(answer.code), provider)
        }
      }
    }
  } catch {
    // Never propagate provider output, including a thrown error or its cause.
    result = unavailable('unknown', provider)
  }
  recordReviewResult(write, input, result)
}
