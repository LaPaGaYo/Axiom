import { afterEach, expect, it, vi } from 'vitest'
import { MISSION_STATUSES } from '../../../shared/axiom-contract/lifecycle'
import { OrchestrationDb } from '../../runtime/orchestration/db/orchestration-db'
import { rpcFixture } from '../rpc-fixture.test-support'
import { planned } from './controller-fixture.test-support'
import { MissionController } from './mission-controller'

const fixtures: ReturnType<typeof rpcFixture>[] = []
afterEach(() => {
  vi.restoreAllMocks()
  for (const f of fixtures.splice(0)) {
    f.db.close()
  }
})

it('a second Mission on the same repository and target cannot start while the first waits to be merged', async () => {
  expect(MISSION_STATUSES).toContain('AWAITING_MERGE')
  const f = rpcFixture()
  fixtures.push(f)
  expect(f.db).toBeInstanceOf(OrchestrationDb)
  const controller = new MissionController(f.db, f.store)
  const first = planned({ ...f, controller })
  const second = planned({ ...f, controller })
  f.store.updateMissionStatus({
    id: first.missionId,
    from: 'PLANNED',
    to: 'AWAITING_MERGE',
    previousStatus: null
  })
  const before = f.store.listAuditEvents({ missionId: second.missionId })
  expect(await f.call('axiom.mission.start', { missionId: second.missionId })).toMatchObject({
    ok: false,
    error: { code: 'mission_target_busy', data: { heldBy: first.missionId } }
  })
  expect(f.store.getMission(second.missionId)?.status).toBe('PLANNED')
  expect(f.store.listAuditEvents({ missionId: second.missionId })).toEqual(before)
})
