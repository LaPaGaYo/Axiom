import { ensureIntegrationBase } from '../../../../axiom/execution/integration-base'
import { prepareRemoteTarget } from '../../../../axiom/integration/target-remote-start'
import { deliverMission } from '../../../../axiom/delivery/mission-deliver'
import { MissionControllerError } from '../../../../axiom/mission-controller/controller-context'
import { isLocalVerificationRepository } from '../../../../axiom/verification/verification-checks'
import { defineMethod } from '../../core'
import {
  MissionCreateParams,
  MissionDeliverParams,
  MissionShowParams,
  MissionListParams,
  MissionStartParams,
  MissionPlanParams,
  MissionPauseParams,
  MissionResumeParams,
  MissionCancelParams
} from '../../../../../shared/axiom-contract/mission-params'
import { getAxiomControlPlane, missionSummary } from '../../../../axiom/control-plane'
import { EffectListParams } from '../../../../../shared/axiom-contract/effects'
import { MissionUsageParams } from '../../../../../shared/axiom-contract/token-usage'
import { missionUsage } from '../../../../axiom/supervision/mission-usage'
import { MissionPendingParams } from '../../../../../shared/axiom-contract/mission-pending'
import { missionPending } from '../../../../axiom/read-models/mission-pending'
import { missionIntegration } from '../../../../axiom/read-models/integration-reads'
import { missionFinalization } from '../../../../axiom/read-models/finalization-reads'
import { latestDeliveryApproval } from '../../../../axiom/approval/delivery-approval'

export const AXIOM_MISSION_METHODS = [
  defineMethod({
    name: 'axiom.mission.deliver',
    permission: 'workspace',
    params: MissionDeliverParams,
    handler: async (p, ctx) => {
      const { missions, store, artifacts } = getAxiomControlPlane(ctx.runtime)
      const result = await deliverMission(ctx.runtime, missions, artifacts, {
        ...p,
        via: ctx.caller?.kind ?? 'unknown'
      })
      return { mission: missionSummary(result.mission, store), approval: result.approval }
    }
  }),
  defineMethod({
    name: 'axiom.mission.pending',
    permission: 'workspace',
    params: MissionPendingParams,
    handler: (p, { runtime }) => missionPending(runtime, p, () => new Date().toISOString())
  }),
  defineMethod({
    name: 'axiom.mission.usage',
    permission: 'workspace',
    params: MissionUsageParams,
    handler: (p, { runtime }) => missionUsage(getAxiomControlPlane(runtime).store, p)
  }),
  defineMethod({
    name: 'axiom.effect.list',
    permission: 'workspace',
    params: EffectListParams,
    handler: (p, { runtime }) => {
      const { missions, store } = getAxiomControlPlane(runtime)
      missions.getMission(p.missionId)
      return { effects: store.listEffects(p) }
    }
  }),
  defineMethod({
    name: 'axiom.mission.plan',
    permission: 'workspace',
    params: MissionPlanParams,
    handler: (p, { runtime }) => getAxiomControlPlane(runtime).planner.start(p.missionId)
  }),
  defineMethod({
    name: 'axiom.mission.create',
    permission: 'workspace',
    params: MissionCreateParams,
    handler: async (p, { runtime }) => {
      const repo = await runtime.showRepo(p.repo)
      const { missions, store } = getAxiomControlPlane(runtime)
      const result = missions.createMission({
        repoId: repo.id,
        repoPath: repo.path,
        targetBranch: p.targetBranch,
        goal: p.goal,
        policy: p.policy,
        provenance: p.goal.provenance
      })
      return { ...result, mission: missionSummary(result.mission, store) }
    }
  }),
  defineMethod({
    name: 'axiom.mission.show',
    permission: 'workspace',
    params: MissionShowParams,
    handler: (p, { runtime }) => {
      const { missions, store } = getAxiomControlPlane(runtime)
      const mission = missionSummary(missions.getMission(p.missionId), store)
      const integration = missionIntegration(store, p.missionId)
      const finalization = missionFinalization(store, p.missionId)
      const approval = latestDeliveryApproval(store, p.missionId)
      return {
        mission,
        ...(approval ? { approval } : {}),
        ...(integration ? { integration } : {}),
        ...(finalization ? { finalization } : {})
      }
    }
  }),
  defineMethod({
    name: 'axiom.mission.list',
    permission: 'workspace',
    params: MissionListParams,
    handler: async (p, { runtime }) => {
      const repo = p.repo === undefined ? undefined : await runtime.showRepo(p.repo)
      const { missions, store } = getAxiomControlPlane(runtime)
      return {
        missions: missions
          .listMissions({
            repoId: repo?.id,
            status: p.status,
            cursor: p.cursor
          })
          .map((mission) => missionSummary(mission, store))
      }
    }
  }),
  defineMethod({
    name: 'axiom.mission.start',
    permission: 'workspace',
    params: MissionStartParams,
    handler: async (p, { runtime }) => {
      const { missions, store } = getAxiomControlPlane(runtime)
      const mission = missions.assertStartable(p.missionId)
      const repo = await runtime.showRepo(`id:${mission.repoId}`)
      if (!isLocalVerificationRepository(repo)) {
        throw new MissionControllerError('repository_not_local', {
          missionId: mission.id,
          repoId: mission.repoId,
          reason: 'The Mission repository must be on this machine before it can start.'
        })
      }
      const target = await prepareRemoteTarget({
        repoPath: mission.repoPath,
        targetBranch: mission.targetBranch,
        missionId: mission.id,
        acknowledgeLocalAhead: p.acknowledgeLocalAhead
      })
      const base = await ensureIntegrationBase({
        repoPath: mission.repoPath,
        targetBranch: mission.targetBranch,
        missionId: mission.id,
        ...(target ? { target: target.head } : {})
      })
      store.appendAuditEvent({
        missionId: mission.id,
        actor: 'MissionController',
        objectKind: 'mission',
        objectId: mission.id,
        event: base.created ? 'integration.base_created' : 'integration.base_reused',
        before: null,
        after: { sha: base.sha, ...(target ? { target } : {}) }
      })
      return { mission: missionSummary(missions.startExecution(p.missionId), store) }
    }
  }),
  defineMethod({
    name: 'axiom.mission.pause',
    permission: 'workspace',
    params: MissionPauseParams,
    handler: (p, { runtime }) => {
      const { missions, store } = getAxiomControlPlane(runtime)
      return { mission: missionSummary(missions.pauseMission(p.missionId, p.reason), store) }
    }
  }),
  defineMethod({
    name: 'axiom.mission.resume',
    permission: 'workspace',
    params: MissionResumeParams,
    handler: (p, { runtime }) => {
      const { missions, store } = getAxiomControlPlane(runtime)
      return { mission: missionSummary(missions.resumeMission(p.missionId, p.reason), store) }
    }
  }),
  defineMethod({
    name: 'axiom.mission.cancel',
    permission: 'workspace',
    params: MissionCancelParams,
    handler: async (p, { runtime }) => {
      const plane = getAxiomControlPlane(runtime)
      const mission = plane.missions.cancelMission(p.missionId, p.reason)
      const { attempts } = await plane.recovery.reconcileAttempts({ missionId: p.missionId })
      return { mission: missionSummary(mission, plane.store), attempts }
    }
  })
]
