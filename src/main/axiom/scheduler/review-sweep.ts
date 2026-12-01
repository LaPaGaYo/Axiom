import type { AxiomStore } from '../db/axiom-store'
import type { DeliveryInput } from '../approval/delivery-check'
import { latestDeliveryApproval } from '../approval/delivery-approval'
import { shouldHoldSweep } from './mission-sweep'

const REVIEW_READ_INTERVAL_MS = 5 * 60_000

export function sweepAwaitingMerge(
  store: AxiomStore,
  read: (input: DeliveryInput) => Promise<void>,
  lastReads: Map<string, number>
): void {
  try {
    if (shouldHoldSweep()) {
      return
    }
    const missions = store.listMissions({ status: 'AWAITING_MERGE' })
    const waiting = new Set(missions.map(({ id }) => id))
    for (const id of lastReads.keys()) {
      if (!waiting.has(id)) {
        lastReads.delete(id)
      }
    }
    const now = Date.now()
    for (const { id: missionId } of missions) {
      const last = lastReads.get(missionId)
      if (last !== undefined && now - last < REVIEW_READ_INTERVAL_MS) {
        continue
      }
      const warn = () => console.warn('[axiom] Review read failed', { missionId })
      try {
        const approval = latestDeliveryApproval(store, missionId)
        if (!approval) {
          continue
        }
        lastReads.set(missionId, now)
        void read({ missionId, approvalId: approval.id, via: 'sweep' }).catch(warn)
      } catch {
        warn()
      }
    }
  } catch {
    console.warn('[axiom] Review sweep failed')
  }
}
