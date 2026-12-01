import { z } from 'zod'
import { GitObjectIdSchema } from '../../../shared/axiom-contract/submission-params'
import type { HostedReviewCreationProvider } from '../../../shared/hosted-review-creation-providers'

export const REVIEW_OBSERVED_EVENT = 'mission.review_observed'
export const REVIEW_UNREADABLE_EVENT = 'mission.review_unreadable'
export const ReviewState = z.enum(['open', 'draft', 'closed', 'merged'])
export const ReviewFields = z.object({
  state: ReviewState,
  checks: z.enum(['pending', 'success', 'failure', 'neutral']).optional().catch(undefined),
  reviewDecision: z
    .enum(['APPROVED', 'CHANGES_REQUESTED', 'REVIEW_REQUIRED'])
    .optional()
    .catch(undefined),
  mergeable: z.enum(['MERGEABLE', 'CONFLICTING', 'UNKNOWN']).optional().catch(undefined),
  headSha: GitObjectIdSchema.optional().catch(undefined)
})
type Identity = { provider: HostedReviewCreationProvider; number: number }
export type ReviewObservation =
  | {
      event: typeof REVIEW_OBSERVED_EVENT
      after: Identity & (z.infer<typeof ReviewFields> | { state: 'gone' })
    }
  | {
      event: typeof REVIEW_UNREADABLE_EVENT
      after: Identity & { reason: 'not_signed_in' | 'unreadable'; remedy?: string }
    }
