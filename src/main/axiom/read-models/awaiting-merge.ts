import { z } from 'zod'
import type { WaitingContext } from './waiting-context'
import type { AxiomStore } from '../db/axiom-store'
import { latestDeliveryApproval } from '../approval/delivery-approval'
import { DELIVERY_CONSUMED_EVENT } from '../approval/delivery-consumption'

const Destination = z.object({ remote: z.string(), branch: z.string(), to: z.string() })

export function awaitingMerge(store: AxiomStore, mission: WaitingContext['mission']) {
  const approval = latestDeliveryApproval(store, mission.id)
  const event =
    approval?.status === 'CONSUMED'
      ? store.getLatestReadModelAudit({
          missionId: mission.id,
          objectKind: 'approval',
          objectId: approval.id,
          events: [DELIVERY_CONSUMED_EVENT]
        })
      : undefined
  const destination = Destination.safeParse(event?.after).data
  return {
    reason: 'awaiting_merge',
    since: approval?.executedAt ?? mission.updatedAt,
    summary: destination
      ? `The integration branch was pushed as ${destination.remote}/${destination.branch} at ${destination.to.slice(0, 7)} and waits to be merged on the hosting platform.`
      : 'The integration branch was pushed and waits to be merged on the hosting platform.'
  }
}
