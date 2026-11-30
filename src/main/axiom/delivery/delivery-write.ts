import type { FetchFailure } from '../integration/target-remote-fetch'
import type { PushFailure } from './delivery-push-answer'
import { current, type DeliveryInput } from '../approval/delivery-check'
import { consume } from '../approval/delivery-consumption'
import {
  audit,
  MissionControllerError,
  type ControllerContext
} from '../mission-controller/controller-context'
import { moveMission, projectMission } from '../mission-controller/mission-lifecycle'

export const DELIVERY_STOPPED_EVENT = 'mission.delivery_stopped'
export type DeliveryStopReason =
  | 'integration_head_unexpected'
  | 'signature_verification_required'
  | 'target_checked_out'
  | 'target_remote_unavailable'
  | 'push_failed'
type Destination = { remote: string; branch: string }
export type DeliveryWrite = DeliveryInput &
  (
    | { kind: 'started'; destination?: Destination }
    | ({ kind: 'stopped'; worktreePath?: string } & (
        | { reason: Exclude<DeliveryStopReason, 'target_remote_unavailable' | 'push_failed'> }
        | { reason: 'target_remote_unavailable'; failure: FetchFailure }
        | { reason: 'push_failed'; failure: PushFailure }
      ))
    | {
        kind: 'inputs_changed'
        reason: 'target_branch_moved' | 'target_branch_not_found' | 'target_remote_changed'
      }
    | { kind: 'completed'; outcome: 'fast_forwarded' | 'up_to_date'; destination?: never }
    | { kind: 'completed'; outcome: 'pushed'; destination: Destination }
  )

export function settle(ctx: ControllerContext, input: DeliveryWrite) {
  const checked = current(ctx, input)
  const { mission, approval, record } = checked
  const identity = { missionId: mission.id, approvalId: approval.id }
  if (input.kind === 'inputs_changed') {
    moveMission(
      ctx,
      mission.id,
      'READY_FOR_APPROVAL',
      'FINALIZING',
      'MissionController',
      input.reason
    )
    return {
      finalize: true,
      refusal: new MissionControllerError('delivery_inputs_changed', {
        ...identity,
        reason: input.reason
      })
    }
  }
  if (input.kind === 'stopped') {
    const details = {
      approvalId: approval.id,
      reason: input.reason,
      targetBranch: record.targetBranch,
      ...('failure' in input ? { failure: input.failure } : {}),
      ...(input.worktreePath === undefined ? {} : { worktreePath: input.worktreePath })
    }
    audit(ctx, {
      missionId: mission.id,
      actor: 'MissionController',
      objectKind: 'mission',
      objectId: mission.id,
      event: DELIVERY_STOPPED_EVENT,
      before: null,
      after: { ...details, via: input.via }
    })
    return {
      refusal: new MissionControllerError('delivery_stopped', { missionId: mission.id, ...details })
    }
  }
  if (input.kind === 'started') {
    audit(ctx, {
      missionId: mission.id,
      actor: 'user',
      objectKind: 'mission',
      objectId: mission.id,
      event: 'mission.delivery_started',
      before: null,
      after: {
        approvalId: approval.id,
        targetBranch: record.targetBranch,
        from: record.targetHead ?? null,
        to: record.integrationHead ?? null,
        via: input.via,
        ...input.destination
      }
    })
    return { mission: projectMission(ctx, mission.id), approval }
  }
  const consumed = consume(ctx, checked, input.outcome, input.via, input.destination)
  if (!consumed) {
    throw new MissionControllerError('stale_state', { approvalId: approval.id })
  }
  return {
    mission: moveMission(
      ctx,
      mission.id,
      'READY_FOR_APPROVAL',
      input.outcome === 'pushed' ? 'AWAITING_MERGE' : 'COMPLETED',
      'MissionController',
      input.outcome === 'pushed' ? 'pushed' : 'delivered'
    ),
    approval: consumed
  }
}

// Called only after the controller write has committed, including the scheduler request.
export function result(value: ReturnType<typeof settle>, schedule: () => void) {
  if (value.finalize) {
    schedule()
  }
  if (value.refusal) {
    throw value.refusal
  }
  return { mission: value.mission, approval: value.approval }
}
