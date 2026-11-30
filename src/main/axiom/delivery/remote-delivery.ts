import type { DeliveryInput } from '../approval/delivery-check'
import type { MissionFinalization } from '../../../shared/axiom-contract/mission-finalization'
import { integrationHeadRef } from '../integration/integration-scratch'
import type { TargetRemote } from '../integration/target-remote'
import { fetchTargetRemote } from '../integration/target-remote-fetch'
import { MissionControllerError } from '../mission-controller/controller-context'
import type { MissionController } from '../mission-controller/mission-controller'
import { pushDelivery } from './delivery-push'
import type { ReviewArtifacts } from './review-report'
import { openDeliveryReview } from './review-step'

export async function deliverRemote(
  missions: MissionController,
  input: DeliveryInput,
  repoPath: string,
  target: TargetRemote,
  record: MissionFinalization,
  integrationHead: string,
  artifacts: ReviewArtifacts
) {
  let fetched: Awaited<ReturnType<typeof fetchTargetRemote>>
  try {
    fetched = await fetchTargetRemote(repoPath, target)
  } catch {
    throw new MissionControllerError('delivery_unavailable', {
      missionId: input.missionId,
      approvalId: input.approvalId,
      reason: 'git_unreadable'
    })
  }
  if (fetched.status === 'failed') {
    return missions.settleDelivery({
      ...input,
      kind: 'stopped',
      reason: 'target_remote_unavailable',
      failure: fetched.failure
    })
  }
  if (fetched.status === 'missing' || fetched.head !== record.targetHead) {
    return missions.settleDelivery({
      ...input,
      kind: 'inputs_changed',
      reason: fetched.status === 'missing' ? 'target_branch_not_found' : 'target_branch_moved'
    })
  }
  if (fetched.head === integrationHead) {
    return missions.settleDelivery({ ...input, kind: 'completed', outcome: 'up_to_date' })
  }
  const ref = integrationHeadRef(input.missionId)
  const destination = { remote: target.remote, branch: ref.slice('refs/heads/'.length) }
  missions.settleDelivery({ ...input, kind: 'started', destination })
  const result = await pushDelivery(repoPath, target.remote, integrationHead, ref)
  if (result !== 'pushed') {
    return missions.settleDelivery({
      ...input,
      kind: 'stopped',
      reason: 'push_failed',
      failure: result
    })
  }
  const settled = missions.settleDelivery({
    ...input,
    kind: 'completed',
    outcome: 'pushed',
    destination
  })
  await openDeliveryReview({
    write: missions.recordReview.bind(missions),
    artifacts,
    input,
    repoPath,
    target,
    record,
    integrationHead
  })
  return settled
}
