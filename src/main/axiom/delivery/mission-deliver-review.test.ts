import type * as ReviewCreation from '../../source-control/hosted-review-creation-provider'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { OrchestrationDb } from '../../runtime/orchestration/db/orchestration-db'
import { getAxiomControlPlane } from '../control-plane'
import { decided, refused } from '../approval/delivery-decision-rpc.test-support'
import { remoteDeliveryFixture } from './remote-delivery.test-support'
import { getForgeProviderById } from '../../source-control/forge-provider'
import { isProviderAuthenticated } from '../../source-control/hosted-review-creation-provider'
import {
  arrangeProvider,
  assertReviewFakes,
  resetReviewFakes
} from './review-provider.test-support'

vi.mock('../../source-control/forge-provider', () => ({ getForgeProviderById: vi.fn() }))
vi.mock('../../source-control/hosted-review-creation-provider', async (importOriginal) => ({
  ...(await importOriginal<typeof ReviewCreation>()),
  isProviderAuthenticated: vi.fn()
}))

const fixtures: Awaited<ReturnType<typeof remoteDeliveryFixture>>[] = []
beforeEach(resetReviewFakes)
afterEach(async () => {
  assertReviewFakes()
  vi.restoreAllMocks()
  for (const f of fixtures.splice(0)) {
    await f.cleanup()
  }
})
async function fixture(options: Parameters<typeof remoteDeliveryFixture>[0] = {}) {
  const f = await remoteDeliveryFixture(options)
  fixtures.push(f)
  expect(f.db).toBeInstanceOf(OrchestrationDb)
  vi.spyOn(getAxiomControlPlane(f.rpc.runtime).artifacts, 'read').mockImplementation((id) =>
    f.artifacts.read(id)
  )
  return f
}
const address = 'https://github.com/example/repository.git'
async function pushed() {
  const f = await fixture()
  const response = decided(await f.deliver())
  expect(f.events('mission.review_unavailable').at(-1)?.after).toEqual({
    approvalId: f.approval.id,
    reason: 'unsupported_host',
    via: 'desktop'
  })
  return { f, response }
}

it('a pushed delivery to an origin on disk records that no provider takes it', async () => {
  const { f, response } = await pushed()
  expect(response.mission.status).toBe('AWAITING_MERGE')
  expect(response.approval).toMatchObject({ status: 'CONSUMED', outcome: 'pushed' })
  expect(f.events('mission.review_unavailable')).toHaveLength(1)
  expect(f.events('mission.review_unavailable')[0]).toMatchObject({
    actor: 'MissionController',
    objectKind: 'mission',
    objectId: f.missionId,
    before: null
  })
  expect(getForgeProviderById).not.toHaveBeenCalled()
  expect(isProviderAuthenticated).not.toHaveBeenCalled()
})

it('asking again after the origin became a hosted address opens the review with the consumed approval', async () => {
  const { f, response } = await pushed()
  await f.r.git('config', 'remote.origin.url', address)
  const provider = arrangeProvider()
  provider.createReview.mockResolvedValue({
    ok: true,
    number: 7,
    url: 'https://github.com/example/repository/pull/7'
  })
  expect(decided(await f.deliver())).toEqual(response)
  expect(f.events('mission.review_opened')).toHaveLength(1)
  expect(f.events('mission.review_opened')[0]?.after).toMatchObject({
    approvalId: f.approval.id,
    base: 'main',
    head: f.head
  })
  expect(provider.createReview.mock.calls[0]?.[1].head).toBe(f.branch)
  expect(f.events('approval.consumed')).toHaveLength(1)
  expect(f.events('mission.delivery_started')).toHaveLength(1)
  const changed = (await pushed()).f
  await changed.r.git('config', 'branch.main.merge', 'refs/heads/changed')
  expect(decided(await changed.deliver()).mission.status).toBe('AWAITING_MERGE')
  expect(changed.events('mission.review_unavailable').at(-1)?.after).toEqual({
    approvalId: changed.approval.id,
    reason: 'target_remote_changed',
    via: 'desktop'
  })
  expect(provider.createReview).toHaveBeenCalledTimes(1)
})

it('asking again after an opened review reads it once and opens nothing', async () => {
  const { f } = await pushed()
  await f.r.git('config', 'remote.origin.url', address)
  const provider = arrangeProvider()
  provider.createReview.mockResolvedValue({
    ok: true,
    number: 7,
    url: 'https://github.com/example/repository/pull/7'
  })
  const response = decided(await f.deliver())
  const events = f.events()
  expect(provider.getReviewForBranch).not.toHaveBeenCalled()
  provider.getReviewForBranch.mockResolvedValue({
    provider: 'github',
    number: 7,
    state: 'open',
    status: 'pending',
    mergeable: 'UNKNOWN',
    title: 'Review',
    url: 'https://github.com/example/repository/pull/7',
    updatedAt: ''
  })
  expect(decided(await f.deliver())).toEqual(response)
  expect(provider.createReview).toHaveBeenCalledTimes(1)
  expect(provider.getReviewForBranch).toHaveBeenCalledTimes(1)
  expect(f.events('mission.review_observed')).toHaveLength(1)
  expect(f.events().slice(0, -1)).toEqual(events)
})

it('a Mission that does not wait to be merged cannot ask again', async () => {
  const local = await fixture({ local: true })
  expect(decided(await local.deliver()).mission.status).toBe('COMPLETED')
  expect(refused(await local.deliver(), 'approval_not_granted').data).toEqual({
    approvalId: local.approval.id,
    status: 'CONSUMED'
  })
  const ready = await fixture({ grant: false })
  expect(refused(await ready.deliver(), 'approval_not_granted').data).toEqual({
    approvalId: ready.approval.id,
    status: 'PENDING'
  })
  expect(
    refused(
      await ready.rpc.call('axiom.mission.deliver', {
        ...ready.input,
        approvalId: local.approval.id
      }),
      'approval_not_found'
    ).data
  ).toEqual({ approvalId: local.approval.id })
  expect(getForgeProviderById).not.toHaveBeenCalled()
})

it('nothing a provider said reaches an audit row or the answer but the fixed word', async () => {
  const { f } = await pushed()
  await f.r.git('config', 'remote.origin.url', address)
  const provider = arrangeProvider()
  const marker = 'private-provider-output-marker'
  provider.createReview.mockResolvedValue({ ok: false, code: 'validation', error: marker })
  const response = await f.deliver()
  expect(decided(response).mission.status).toBe('AWAITING_MERGE')
  expect(f.events('mission.review_unavailable').at(-1)?.after).toEqual({
    approvalId: f.approval.id,
    reason: 'validation',
    provider: 'github',
    via: 'desktop'
  })
  for (const value of [response, f.events()]) {
    expect(JSON.stringify(value)).not.toContain(marker)
    expect(JSON.stringify(value)).not.toContain(address)
  }
  const events = f.events('mission.review_unavailable')
  provider.createReview.mockImplementationOnce(async () => {
    f.missions.cancelMission(f.missionId, 'Canceled while opening review')
    return { ok: true, number: 9, url: 'https://github.com/example/repository/pull/9' }
  })
  expect(decided(await f.deliver()).mission.status).toBe('AWAITING_MERGE')
  expect(f.store.getMission(f.missionId)?.status).toBe('CANCELED')
  expect(f.events('mission.review_unavailable')).toEqual(events)
  expect(f.events('mission.review_opened')).toHaveLength(0)
})
