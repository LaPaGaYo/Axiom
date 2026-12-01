import type * as ReviewCreation from '../../source-control/hosted-review-creation-provider'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { HostedReviewInfo } from '../../../shared/hosted-review'
import { OrchestrationDb } from '../../runtime/orchestration/db/orchestration-db'
import { getAxiomControlPlane } from '../control-plane'
import { decided } from '../approval/delivery-decision-rpc.test-support'
import { remoteDeliveryFixture } from './remote-delivery.test-support'
import { getForgeProviderById } from '../../source-control/forge-provider'
import {
  isProviderAuthenticated,
  reviewCopy
} from '../../source-control/hosted-review-creation-provider'
import {
  arrangeProvider,
  assertReviewFakes,
  resetReviewFakes
} from './review-provider.test-support'
import { readDeliveryReview } from './review-read'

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
async function fixture() {
  const f = await remoteDeliveryFixture()
  fixtures.push(f)
  expect(f.db).toBeInstanceOf(OrchestrationDb)
  vi.spyOn(getAxiomControlPlane(f.rpc.runtime).artifacts, 'read').mockImplementation((id) =>
    f.artifacts.read(id)
  )
  decided(await f.deliver())
  const input = { ...f.input, via: 'desktop' }
  return {
    ...f,
    input,
    read: (via = input.via) =>
      readDeliveryReview(f.rpc.runtime, f.missions.recordReview.bind(f.missions), {
        ...input,
        via
      }),
    observations: () =>
      f
        .events()
        .filter(({ event }) =>
          ['mission.review_observed', 'mission.review_unreadable'].includes(event)
        )
  }
}
async function opened(
  number: number | undefined = 7,
  providerId: Parameters<typeof arrangeProvider>[0] = 'github'
) {
  const f = await fixture()
  await f.r.git(
    'config',
    'remote.origin.url',
    `https://${providerId === 'gitlab' ? 'gitlab' : 'github'}.com/example/repository.git`
  )
  const provider = arrangeProvider(providerId)
  if (number === 0) {
    provider.createReview.mockResolvedValue({
      ok: false,
      code: 'already_exists',
      error: '',
      existingReview: { url: 'https://github.com/example/repository/pull/7' }
    })
  } else {
    provider.createReview.mockResolvedValue({
      ok: true,
      number,
      url: 'https://github.com/example/repository/pull/7'
    })
  }
  decided(await f.deliver())
  expect(f.events('mission.review_opened')).toHaveLength(1)
  vi.mocked(getForgeProviderById).mockClear()
  vi.mocked(isProviderAuthenticated).mockClear()
  return { ...f, provider }
}
function answer(f: { head: string }): HostedReviewInfo {
  return {
    provider: 'github',
    number: 7,
    state: 'open',
    status: 'pending',
    reviewDecision: 'REVIEW_REQUIRED',
    mergeable: 'MERGEABLE',
    headSha: f.head,
    title: 'Review',
    url: 'https://github.com/example/repository/pull/7',
    updatedAt: ''
  }
}

it('a Mission without an opened review is not read', async () => {
  const unopened = await fixture()
  const events = unopened.events()
  await unopened.read()
  expect(unopened.events()).toEqual(events)
  expect(getForgeProviderById).not.toHaveBeenCalled()
  expect(isProviderAuthenticated).not.toHaveBeenCalled()
  const unnumbered = await opened(0)
  const numberedEvents = unnumbered.events()
  await unnumbered.read()
  expect(unnumbered.events()).toEqual(numberedEvents)
  expect(getForgeProviderById).not.toHaveBeenCalled()
  expect(isProviderAuthenticated).not.toHaveBeenCalled()
})

it('an opened review is read by its branch and its recorded number', async () => {
  const f = await opened()
  f.provider.getReviewForBranch.mockResolvedValue(answer(f))
  await f.read()
  expect(f.provider.getReviewForBranch).toHaveBeenCalledTimes(1)
  expect(f.provider.getReviewForBranch.mock.calls[0]).toEqual([
    {
      repoPath: f.r.repo,
      executionHostId: 'local',
      branch: `axiom/integration/${f.missionId}`,
      linkedReviewNumber: 7
    }
  ])
  expect(isProviderAuthenticated).toHaveBeenCalledExactlyOnceWith('github', f.r.repo, 'local')
  expect(f.provider.getReviewByNumber).not.toHaveBeenCalled()
})

it('an open review records its state its checks and its review decision', async () => {
  const f = await opened()
  const mission = f.store.getMission(f.missionId)
  const approval = f.store.getApproval(f.approval.id)
  f.provider.getReviewForBranch.mockResolvedValue(answer(f))
  await f.read()
  expect(f.observations()).toHaveLength(1)
  expect(f.observations()[0]).toMatchObject({
    actor: 'MissionController',
    objectKind: 'mission',
    objectId: f.missionId,
    before: null,
    event: 'mission.review_observed'
  })
  expect(f.observations()[0]?.after).toEqual({
    approvalId: f.approval.id,
    provider: 'github',
    number: 7,
    state: 'open',
    checks: 'pending',
    reviewDecision: 'REVIEW_REQUIRED',
    mergeable: 'MERGEABLE',
    headSha: f.head,
    via: 'desktop'
  })
  expect(f.store.getMission(f.missionId)).toEqual(mission)
  expect(f.store.getApproval(f.approval.id)).toEqual(approval)
})

it('a read that finds nothing new writes no second row', async () => {
  const f = await opened()
  f.provider.getReviewForBranch.mockResolvedValue(answer(f))
  await f.read()
  await f.read()
  await f.read('sweep')
  expect(f.observations()).toHaveLength(1)
  for (const identity of [
    { provider: 'gitlab', number: 7 },
    { provider: 'github', number: 8 }
  ] as const) {
    f.missions.recordReview({
      ...f.input,
      result: { event: 'mission.review_observed', after: { ...identity, state: 'closed' } }
    })
  }
  expect(f.observations()).toHaveLength(1)
})

it('a changed state writes one more row', async () => {
  const f = await opened()
  f.provider.getReviewForBranch
    .mockResolvedValueOnce(answer(f))
    .mockResolvedValueOnce({ ...answer(f), status: 'failure' })
    .mockResolvedValueOnce({ ...answer(f), state: 'closed' })
  await f.read()
  await f.read()
  await f.read()
  expect(f.observations()).toHaveLength(3)
  expect(f.observations().map(({ after }) => after)).toMatchObject([
    { state: 'open', checks: 'pending' },
    { state: 'open', checks: 'failure' },
    { state: 'closed' }
  ])
  f.provider.getReviewForBranch.mockRejectedValue(new Error(['lookup', 'failed'].join('-')))
  await f.read()
  await f.read()
  expect(f.observations()).toHaveLength(4)
  expect(f.observations()[3]?.event).toBe('mission.review_unreadable')
})

it('a provider without a sign-in is not asked and the instruction is recorded', async () => {
  const f = await opened(7, 'gitlab')
  vi.mocked(isProviderAuthenticated).mockResolvedValue(false)
  await f.read()
  await f.read('sweep')
  expect(f.observations()).toHaveLength(1)
  expect(f.observations()[0]).toMatchObject({
    event: 'mission.review_unreadable',
    after: {
      approvalId: f.approval.id,
      provider: 'gitlab',
      number: 7,
      reason: 'not_signed_in',
      remedy: reviewCopy('gitlab').authInstruction,
      via: 'desktop'
    }
  })
  expect(f.provider.getReviewForBranch).not.toHaveBeenCalled()
  expect(getForgeProviderById).not.toHaveBeenCalled()
})

it('a read that throws records unreadable and nothing the provider said', async () => {
  const f = await opened()
  const marker = ['private', 'lookup', 'diagnostic'].join('-')
  const logs = ['log', 'warn', 'error', 'info', 'debug'] as const
  const spies = logs.map((method) => vi.spyOn(console, method).mockImplementation(() => {}))
  f.provider.getReviewForBranch.mockRejectedValue(new Error(marker))
  await expect(f.read()).resolves.toBeUndefined()
  expect(f.observations()).toHaveLength(1)
  expect(f.observations()[0]?.after).toEqual({
    approvalId: f.approval.id,
    provider: 'github',
    number: 7,
    reason: 'unreadable',
    via: 'desktop'
  })
  expect(JSON.stringify(f.events())).not.toContain(marker)
  for (const spy of spies) {
    expect(JSON.stringify(spy.mock.calls)).not.toContain(marker)
  }
  vi.mocked(isProviderAuthenticated).mockRejectedValue(new Error(marker))
  await expect(f.read()).resolves.toBeUndefined()
  vi.mocked(f.rpc.runtime.showRepo).mockRejectedValue(new Error(marker))
  await expect(f.read()).resolves.toBeUndefined()
  expect(f.observations()).toHaveLength(1)
  await expect(
    readDeliveryReview(
      f.rpc.runtime,
      () => {
        throw new Error(marker)
      },
      f.input
    )
  ).resolves.toBeUndefined()
})

it('no answer and an answer with another number record that the review is gone', async () => {
  const f = await opened()
  f.provider.getReviewForBranch
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ ...answer(f), number: 8 })
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await f.read()
    expect(f.observations()).toHaveLength(1)
    expect(f.observations()[0]?.after).toEqual({
      approvalId: f.approval.id,
      provider: 'github',
      number: 7,
      state: 'gone',
      via: 'desktop'
    })
  }
})

it('a value outside the closed lists is left out of the row', async () => {
  const f = await opened()
  f.provider.getReviewForBranch.mockResolvedValue(
    Object.assign(answer(f), {
      status: 'future_check',
      mergeable: 'future_merge',
      reviewDecision: 'future_decision',
      headSha: 'not a commit'
    })
  )
  await f.read()
  expect(f.observations()).toHaveLength(1)
  expect(f.observations()[0]?.after).toEqual({
    approvalId: f.approval.id,
    provider: 'github',
    number: 7,
    state: 'open',
    via: 'desktop'
  })
  f.provider.getReviewForBranch.mockResolvedValue(
    Object.assign(answer(f), { state: 'future_state' })
  )
  await f.read()
  expect(f.observations()).toHaveLength(2)
  expect(f.observations()[1]?.after).toEqual({
    approvalId: f.approval.id,
    provider: 'github',
    number: 7,
    reason: 'unreadable',
    via: 'desktop'
  })
})

it('a Mission that stopped waiting gets no row', async () => {
  const f = await opened()
  f.provider.getReviewForBranch.mockImplementation(async () => {
    f.missions.cancelMission(f.missionId, 'Canceled during review read')
    return answer(f)
  })
  await expect(f.read()).resolves.toBeUndefined()
  expect(f.observations()).toHaveLength(0)
})
