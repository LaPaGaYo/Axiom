import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { OrchestrationDb } from '../../runtime/orchestration/db'
import { MissionController } from '../mission-controller/mission-controller'
import * as e2e from '../../e2e-config'
import { fixture, createInput } from '../mission-controller/controller-fixture.test-support'
import { requestDeliveryApproval } from '../approval/delivery-approval'
import type { DeliveryInput } from '../approval/delivery-check'
import { sweepAwaitingMerge } from './review-sweep'

let f: ReturnType<typeof fixture>
const lastReads = new Map<string, number>()
const read = vi.fn<(input: DeliveryInput) => Promise<void>>()
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(1_000_000)
  vi.stubEnv('AXIOM_E2E_RUN_SWEEP', undefined)
  vi.spyOn(e2e, 'getMainE2EConfig').mockReturnValue({ ...e2e.getMainE2EConfig(), enabled: false })
  f = fixture()
  expect(f.db).toBeInstanceOf(OrchestrationDb)
  lastReads.clear()
  read.mockReset().mockResolvedValue(undefined)
})
afterEach(() => {
  f.db.close()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})
function mission(status: 'AWAITING_MERGE' | 'PAUSED' | 'BLOCKED' | 'EXECUTING', approval = true) {
  const { mission: created } = new MissionController(f.db, f.store).createMission(createInput)
  f.store.updateMissionStatus({
    id: created.id,
    from: created.status,
    to: status,
    previousStatus: null
  })
  if (approval) {
    requestDeliveryApproval(f.store, created.id, 'report', '2026-11-30T12:00:00Z')
  }
  return created.id
}
function sweep() {
  sweepAwaitingMerge(f.store, read, lastReads)
}

it('the review sweep reads each Mission that waits to be merged with its latest approval', () => {
  const waiting = [mission('AWAITING_MERGE'), mission('AWAITING_MERGE')]
  mission('PAUSED')
  mission('BLOCKED')
  mission('EXECUTING')
  mission('AWAITING_MERGE', false)
  const approvals = waiting.map((id) =>
    requestDeliveryApproval(f.store, id, 'new-report', '2026-11-30T13:00:00Z')
  )
  const list = vi.spyOn(f.store, 'listMissions')
  sweep()
  expect(list).toHaveBeenCalledExactlyOnceWith({ status: 'AWAITING_MERGE' })
  expect(read).toHaveBeenCalledTimes(2)
  for (const approval of approvals) {
    expect(read).toHaveBeenCalledWith({
      missionId: approval.missionId,
      approvalId: approval.id,
      via: 'sweep'
    })
  }
})

it('the review sweep reads a Mission again only after five minutes', async () => {
  const waiting = [mission('AWAITING_MERGE'), mission('AWAITING_MERGE')]
  sweep()
  expect(read).toHaveBeenCalledTimes(2)
  await vi.advanceTimersByTimeAsync(60_000)
  sweep()
  expect(read).toHaveBeenCalledTimes(2)
  await vi.advanceTimersByTimeAsync(4 * 60_000)
  sweep()
  expect(read).toHaveBeenCalledTimes(4)
  f.store.updateMissionStatus({
    id: waiting[0],
    from: 'AWAITING_MERGE',
    to: 'PAUSED',
    previousStatus: 'AWAITING_MERGE'
  })
  sweep()
  expect(lastReads.has(waiting[0])).toBe(false)
  expect(lastReads.has(waiting[1])).toBe(true)
  sweepAwaitingMerge(f.store, read, new Map())
  expect(read).toHaveBeenCalledTimes(5)
})

it('the review sweep is silent when no Mission waits to be merged', () => {
  mission('PAUSED')
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  lastReads.set('finished-mission', 0)
  sweep()
  expect(read).not.toHaveBeenCalled()
  expect(warn).not.toHaveBeenCalled()
  expect(lastReads.size).toBe(0)
})

it('a read that fails leaves one warning and the next Mission is still read', async () => {
  const first = mission('AWAITING_MERGE')
  const second = mission('AWAITING_MERGE')
  const marker = ['private', 'sweep', 'diagnostic'].join('-')
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  read.mockImplementation(async ({ missionId }) => {
    if (missionId === first) {
      throw new Error(marker)
    }
  })
  sweep()
  await vi.advanceTimersByTimeAsync(0)
  expect(read).toHaveBeenCalledTimes(2)
  expect(read.mock.calls.some(([input]) => input.missionId === second)).toBe(true)
  expect(warn.mock.calls).toEqual([['[axiom] Review read failed', { missionId: first }]])
  expect(JSON.stringify(warn.mock.calls)).not.toContain(marker)
  warn.mockClear()
  read.mockClear()
  vi.spyOn(f.store, 'listMissions').mockImplementation(() => {
    throw new Error(marker)
  })
  sweep()
  expect(warn.mock.calls).toEqual([['[axiom] Review sweep failed']])
  expect(read).not.toHaveBeenCalled()
})

it('the review sweep is held under e2e unless a spec asks', () => {
  mission('AWAITING_MERGE')
  vi.spyOn(e2e, 'getMainE2EConfig').mockReturnValue({ ...e2e.getMainE2EConfig(), enabled: true })
  const list = vi.spyOn(f.store, 'listMissions')
  sweep()
  expect(list).not.toHaveBeenCalled()
  expect(read).not.toHaveBeenCalled()
  vi.stubEnv('AXIOM_E2E_RUN_SWEEP', '1')
  sweep()
  expect(read).toHaveBeenCalledTimes(1)
  lastReads.clear()
  vi.spyOn(e2e, 'getMainE2EConfig').mockReturnValue({ ...e2e.getMainE2EConfig(), enabled: false })
  vi.stubEnv('AXIOM_E2E_RUN_SWEEP', '0')
  sweep()
  expect(read).toHaveBeenCalledTimes(2)
})
