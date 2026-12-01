import { getAxiomControlPlane } from './control-plane'
import { stopHeadlessAttemptWatchers } from './execution/headless-attempt-watcher'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { ATTEMPT_RECONCILE_INTERVAL_MS, type RecoveryReport } from './recovery/recovery-service'
import { sweepExecutingMissions } from './scheduler/mission-sweep'
import { sweepAwaitingMerge } from './scheduler/review-sweep'
import { readDeliveryReview } from './delivery/review-read'
import { isAxiomSchemaNewer } from './schema-support'

export async function startAxiomControlPlane(
  runtime: OrcaRuntimeService
): Promise<RecoveryReport | undefined> {
  let plane: ReturnType<typeof getAxiomControlPlane>
  try {
    plane = getAxiomControlPlane(runtime)
  } catch (error) {
    if (!isAxiomSchemaNewer(error)) {
      throw error
    }
    console.warn('[axiom] Control Plane not started: database written by a newer Axiom', error.data)
    return
  }
  if (plane.started) {
    return
  }
  const report = plane.recovery.recover()
  plane.started = true
  const generation = ++plane.bootGeneration
  try {
    await plane.verification.recoverAtBoot()
  } catch {
    console.warn('[axiom] Verification recovery failed; continuing Control Plane startup')
  }
  if (!plane.started || generation !== plane.bootGeneration) {
    return
  }
  try {
    await plane.effects.recoverAtBoot()
  } catch {
    console.warn('[axiom] Effect recovery incomplete; continuing Control Plane startup')
  }
  if (!plane.started || generation !== plane.bootGeneration) {
    return
  }
  plane.effects.start()
  const reconcile = () => {
    void plane.effects
      .recoverAtBoot()
      .catch(() => {
        console.warn('[axiom] Effect recovery incomplete')
      })
      .then(() => {
        if (plane.started && generation === plane.bootGeneration) {
          const drain = plane.effects.kick()
          void plane.recovery.reconcileAttempts().catch(() => {
            console.warn('[axiom] Attempt reconciliation failed')
          })
          return drain
        }
        return undefined
      })
      .catch(() => {
        console.warn('[axiom] Effect outbox drain failed')
      })
    void plane.verification.kick().catch(() => {
      console.warn('[axiom] Verification preparation failed')
    })
  }
  reconcile()
  const lastReviewReads = new Map<string, number>()
  plane.attemptReconcileTimer = setInterval(() => {
    reconcile()
    sweepExecutingMissions(plane.store, plane.scheduler)
    sweepAwaitingMerge(
      plane.store,
      (input) =>
        readDeliveryReview(runtime, plane.missions.recordReview.bind(plane.missions), input),
      lastReviewReads
    )
  }, ATTEMPT_RECONCILE_INTERVAL_MS)
  plane.attemptReconcileTimer.unref()
  for (const mission of report.missions) {
    plane.syncConsumer(mission.id)
  }
  for (const mission of report.missions) {
    if (mission.status === 'EXECUTING' && !report.blocked.some(({ id }) => id === mission.id)) {
      void plane.scheduler.scheduleRound(mission.id, 'resume').catch(() => {
        console.warn('[axiom] Scheduler round failed', { missionId: mission.id, trigger: 'resume' })
      })
    }
  }
  return report
}

export function stopAxiomControlPlane(runtime: OrcaRuntimeService): void {
  stopHeadlessAttemptWatchers(runtime)
  let plane: ReturnType<typeof getAxiomControlPlane>
  try {
    plane = getAxiomControlPlane(runtime)
  } catch (error) {
    if (!isAxiomSchemaNewer(error)) {
      throw error
    }
    return
  }
  plane.started = false
  plane.bootGeneration += 1
  void plane.effects.stop().catch(() => {
    console.warn('[axiom] Effect outbox shutdown did not complete')
  })
  void plane.verification.stop().catch(() => {
    console.warn('[axiom] Verification shutdown did not complete')
  })
  clearInterval(plane.attemptReconcileTimer)
  plane.attemptReconcileTimer = undefined
  for (const consumer of plane.consumers.values()) {
    consumer.stop()
  }
  plane.consumers.clear()
}
