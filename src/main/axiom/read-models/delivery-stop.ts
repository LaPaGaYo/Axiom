import { z } from 'zod'
import type { AxiomStore } from '../db/axiom-store'
import { DELIVERY_STOPPED_EVENT } from '../delivery/delivery-write'

const Stop = z.object({
  approvalId: z.string(),
  targetBranch: z.string(),
  reason: z.enum([
    'target_checked_out',
    'target_remote_unavailable',
    'push_failed',
    'signature_verification_required',
    'integration_head_unexpected'
  ]),
  worktreePath: z.string().optional(),
  failure: z
    .string()
    .regex(/^[a-z_]{1,40}$/)
    .catch('unknown')
})

export function deliveryStop(
  store: AxiomStore,
  missionId: string,
  approvalId: string,
  grantedSequence: number
) {
  const event = store.getLatestReadModelAudit({
    missionId,
    objectKind: 'mission',
    objectId: missionId,
    events: [DELIVERY_STOPPED_EVENT]
  })
  const stop = Stop.safeParse(event?.after)
  if (
    !event ||
    event.sequence <= grantedSequence ||
    !stop.success ||
    stop.data.approvalId !== approvalId
  ) {
    return undefined
  }
  const { targetBranch, worktreePath, reason, failure } = stop.data
  const summaries = {
    target_checked_out: `Target branch ${targetBranch} is checked out at ${worktreePath}. Free the branch there before delivering again with the same approval.`,
    target_remote_unavailable: `The remote counterpart of target branch ${targetBranch} could not be fetched (${failure}). The same approval can be used once the remote is reachable.`,
    push_failed: `The push of the integration branch was not confirmed (${failure}). Delivering again with the same approval is safe.`,
    signature_verification_required: `Target branch ${targetBranch}: this repository demands verified signatures for merges; the integration commits are unsigned.`,
    integration_head_unexpected: `Target branch ${targetBranch}: the integration branch is not at its recorded commit.`
  }
  return { reason: 'delivery_stopped', since: event.createdAt, summary: summaries[reason] }
}
