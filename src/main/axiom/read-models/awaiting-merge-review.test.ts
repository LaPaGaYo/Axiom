import { afterEach, expect, it, vi } from 'vitest'
import { OrchestrationDb } from '../../runtime/orchestration/db/orchestration-db'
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
async function fixture(waiting = true, local = false) {
  const f = await remoteDeliveryFixture({ local, grant: waiting })
  fixtures.push(f)
  expect(f.db).toBeInstanceOf(OrchestrationDb)
  if (waiting) {
    f.store.consumeApproval({
      id: f.approval.id,
      outcome: 'pushed',
      executedAt: utcTimestamp(f.approval.createdAt)
    })
    f.store.updateMissionStatus({
      id: f.missionId,
      from: 'READY_FOR_APPROVAL',
      to: 'AWAITING_MERGE',
      previousStatus: null
    })
  }
  return f
}
function review(
  f: Awaited<ReturnType<typeof fixture>>,
  event: string,
  after: Record<string, string | number | boolean | null>
) {
  f.store.appendAuditEvent({
    missionId: f.missionId,
    actor: 'MissionController',
    objectKind: 'mission',
    objectId: f.missionId,
    event,
    before: null,
    after: { approvalId: f.approval.id, ...after }
  })
}
const original = 'The integration branch was pushed and waits to be merged on the hosting platform.'

it('a Mission with an opened review shows its number and address', async () => {
  const f = await fixture()
  review(f, 'mission.review_opened', {
    provider: 'github',
    number: 7,
    url: 'https://github.com/example/repository/pull/7',
    verified: true
  })
  expect((await f.pending())[0]?.summary).toBe(
    `${original} A pull request #7 is open at https://github.com/example/repository/pull/7.`
  )
  const since = (await f.pending())[0]?.since
  review(f, 'mission.review_opened', { provider: 'github', number: -1 })
  expect((await f.pending())[0]?.summary).toBe(`${original} A pull request is open.`)
  expect((await f.pending())[0]?.since).toBe(since)
})

it('a merge request on GitLab is called a merge request and an unverified platform is named', async () => {
  const f = await fixture()
  review(f, 'mission.review_opened', {
    provider: 'gitlab',
    number: 8,
    url: 'https://gitlab.com/example/repository/-/merge_requests/8',
    verified: false
  })
  expect((await f.pending())[0]?.summary).toBe(
    `${original} A merge request #8 is open at https://gitlab.com/example/repository/-/merge_requests/8 (on a hosting platform Axiom has not verified).`
  )
})

it('a Mission without a review shows the word the instruction and how to ask again', async () => {
  const f = await fixture()
  for (const remedy of ['Run gh auth login', undefined]) {
    review(f, 'mission.review_unavailable', {
      reason: 'not_signed_in',
      ...(remedy ? { remedy } : {})
    })
    const items = await f.pending()
    expect(items[0]?.summary).toBe(
      `${original} No pull request was opened (not_signed_in).${remedy ? ` ${remedy}.` : ''} Delivering again with the same approval retries it; it can also be opened by hand on the hosting platform.`
    )
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      blocking: true,
      reason: 'awaiting_merge',
      actions: ['axiom.mission.cancel']
    })
  }
})

it('an awaiting merge item without a review record keeps the sentence of today', async () => {
  const f = await fixture()
  expect((await f.pending())[0]?.summary).toBe(original)
  review(f, 'mission.review_opened', { approvalId: 'unrelated-approval', number: 1 })
  expect((await f.pending())[0]?.summary).toBe(original)
  f.store.appendAuditEvent({
    missionId: f.missionId,
    actor: 'test',
    objectKind: 'approval',
    objectId: f.approval.id,
    event: 'approval.consumed',
    before: null,
    after: { remote: 'origin', branch: f.branch, to: f.head }
  })
  expect((await f.pending())[0]?.summary).toBe(
    `The integration branch was pushed as origin/${f.branch} at ${f.head.slice(0, 7)} and waits to be merged on the hosting platform.`
  )
})

it('a review record with an unknown word or a malformed address shows unknown and no address', async () => {
  const f = await fixture()
  for (const reason of ['private output', 'x'.repeat(41), 5, null]) {
    review(f, 'mission.review_unavailable', { reason, remedy: 'private! output' })
    const summary = (await f.pending())[0]?.summary
    expect(summary).toContain('No pull request was opened (unknown). Delivering again')
    expect(summary).not.toContain('private')
  }
  for (const url of [
    'javascript:alert(1)',
    'https://example.invalid',
    'https://example.invalid/has space',
    'https://example.invalid@another.invalid/path',
    9,
    null
  ]) {
    review(f, 'mission.review_opened', { number: 0, url })
    expect((await f.pending())[0]?.summary).toBe(`${original} A pull request is open.`)
  }
  review(f, 'mission.review_unavailable', { reason: 'future_word' })
  expect((await f.pending())[0]?.summary).toContain('(future_word)')
})

it('the approval sentences say that a review is opened where a sign-in is configured', async () => {
  for (const local of [false, true]) {
    const f = await fixture(false, local)
    const suffix =
      ' A pull or merge request against that branch is then opened where a sign-in for the hosting platform is configured.'
    const pending = (await f.pending())[0]
    if (!local) {
      expect(pending?.summary).toContain(suffix)
    } else {
      expect(pending?.summary).toBe(
        `Delivery to main: integration ${f.head.slice(0, 7)}, target ${f.r.initial.slice(0, 7)}, report ${f.record.reportArtifactId}; approval expires ${f.approval.expiresAt}.`
      )
    }
    decided(await f.rpc.call('axiom.approval.grant', { approvalId: f.approval.id }))
    const granted = (await f.pending())[0]
    if (!local) {
      expect(granted?.summary).toContain(suffix)
    } else {
      expect(granted?.summary).toBe(
        `Delivery approved to main: integration ${f.head.slice(0, 7)}, target ${f.r.initial.slice(0, 7)}, report ${f.record.reportArtifactId}.`
      )
    }
  }
})
