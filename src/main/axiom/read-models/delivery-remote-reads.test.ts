import { afterEach, expect, it, vi } from 'vitest'
import { OrchestrationDb } from '../../runtime/orchestration/db/orchestration-db'
import { MISSION_STATUSES } from '../../../shared/axiom-contract/lifecycle'
import { remoteDeliveryFixture } from '../delivery/remote-delivery.test-support'
import { decided } from '../approval/delivery-decision-rpc.test-support'
import { utcTimestamp } from './waiting-context'

const fixtures: Awaited<ReturnType<typeof remoteDeliveryFixture>>[] = []
afterEach(async () => {
  vi.restoreAllMocks()
  for (const f of fixtures.splice(0)) {
    await f.cleanup()
  }
})
async function fixture(options: Parameters<typeof remoteDeliveryFixture>[0] = {}) {
  const f = await remoteDeliveryFixture(options)
  fixtures.push(f)
  expect(f.db).toBeInstanceOf(OrchestrationDb)
  return f
}
function stop(
  f: Awaited<ReturnType<typeof fixture>>,
  reason: string,
  failure: string | number | null
) {
  f.store.appendAuditEvent({
    missionId: f.missionId,
    actor: 'test',
    objectKind: 'mission',
    objectId: f.missionId,
    event: 'mission.delivery_stopped',
    before: null,
    after: { approvalId: f.approval.id, targetBranch: 'main', reason, failure }
  })
}

it('the pending item of a failed push names the failure word and says the approval can be used again', async () => {
  const f = await fixture()
  stop(f, 'push_failed', 'rejected')
  const item = (await f.pending())[0]
  expect(item?.reason).toBe('delivery_stopped')
  expect(item?.summary).toContain('rejected')
  expect(item?.summary).toContain('same approval')
  expect(item?.summary).toContain('safe')
  stop(f, 'target_remote_unavailable', 'unreachable')
  expect((await f.pending())[0]?.summary).toContain('could not be fetched')
  expect((await f.pending())[0]?.summary).toContain('unreachable')
  expect((await f.pending())[0]?.summary).toContain('same approval')
  for (const failure of ['future_failure', 'private output', 'x'.repeat(41), 5, null]) {
    stop(f, 'push_failed', failure)
    const summary = (await f.pending())[0]?.summary
    expect(summary).toContain(failure === 'future_failure' ? failure : 'unknown')
    expect(summary).not.toContain('private output')
  }
})

it('a stop reason this build does not know is not shown', async () => {
  const f = await fixture()
  stop(f, 'future_stop', 'rejected')
  expect((await f.pending())[0]?.reason).toBe('delivery_approved')
})

it('a Mission that waits to be merged shows where its branch was pushed and can only be canceled', async () => {
  expect(MISSION_STATUSES).toContain('AWAITING_MERGE')
  const f = await fixture()
  const executedAt = utcTimestamp(f.approval.createdAt)
  f.store.consumeApproval({ id: f.approval.id, outcome: 'pushed', executedAt })
  f.store.updateMissionStatus({
    id: f.missionId,
    from: 'READY_FOR_APPROVAL',
    to: 'AWAITING_MERGE',
    previousStatus: null
  })
  const audit = {
    missionId: f.missionId,
    actor: 'test',
    objectKind: 'approval',
    objectId: f.approval.id,
    event: 'approval.consumed',
    before: null
  }
  f.store.appendAuditEvent({ ...audit, after: { remote: 'origin', branch: f.branch, to: f.head } })
  const items = await f.pending()
  expect(items).toHaveLength(1)
  expect(items[0]).toMatchObject({
    reason: 'awaiting_merge',
    blocking: true,
    since: executedAt,
    actions: ['axiom.mission.cancel']
  })
  expect(items[0]?.summary).toContain(`origin/${f.branch}`)
  expect(items[0]?.summary).toContain(f.head.slice(0, 7))
  expect(items[0]?.summary).toContain('hosting platform')
  f.store.appendAuditEvent({ ...audit, after: {} })
  const fallback = await f.pending()
  expect(fallback).toHaveLength(1)
  expect(fallback[0]?.summary).toBe(
    'The integration branch was pushed and waits to be merged on the hosting platform.'
  )
})

it('the pending item of a delivery approval says that the delivery is a push when the target has a remote counterpart', async () => {
  for (const local of [false, true]) {
    const f = await fixture({ local, grant: false })
    const before = (await f.pending())[0]
    expect(before?.reason).toBe('delivery_approval_pending')
    if (local) {
      expect(before?.summary).toBe(
        `Delivery to main: integration ${f.head.slice(0, 7)}, target ${f.r.initial.slice(0, 7)}, report ${f.record?.reportArtifactId}; approval expires ${f.approval.expiresAt}.`
      )
    } else {
      expect(before?.summary).toContain('pushes the integration branch to the remote')
      expect(before?.summary).toContain('refs/remotes/origin/main')
    }
    decided(await f.rpc.call('axiom.approval.grant', { approvalId: f.approval.id }))
    const after = (await f.pending())[0]
    expect(after?.reason).toBe('delivery_approved')
    if (local) {
      expect(after?.summary).toBe(
        `Delivery approved to main: integration ${f.head.slice(0, 7)}, target ${f.r.initial.slice(0, 7)}, report ${f.record?.reportArtifactId}.`
      )
    } else {
      expect(after?.summary).toContain('pushes the integration branch to the remote')
      expect(after?.summary).toContain('refs/remotes/origin/main')
    }
  }
})
