import { afterEach, expect, it, vi } from 'vitest'
import { OrchestrationDb } from '../../runtime/orchestration/db/orchestration-db'
import { remoteDeliveryFixture } from '../delivery/remote-delivery.test-support'
import { utcTimestamp } from './waiting-context'

const fixtures: Awaited<ReturnType<typeof remoteDeliveryFixture>>[] = []
type Fixture = Awaited<ReturnType<typeof remoteDeliveryFixture>>
type Fields = Record<string, string | number | boolean | null>
afterEach(async () => {
  vi.restoreAllMocks()
  for (const f of fixtures.splice(0)) {
    await f.cleanup()
  }
})
const original = 'The integration branch was pushed and waits to be merged on the hosting platform.'
const address = 'https://github.com/example/repository/pull/7'
const opened = ` A pull request #7 is open at ${address}.`
const resolve = ' Resolve this on the hosting platform, or cancel the Mission.'
const note = ' (on a hosting platform Axiom has not verified)'
function row(
  f: Fixture,
  event: string,
  after: Parameters<Fixture['store']['appendAuditEvent']>[0]['after']
) {
  f.store.appendAuditEvent({
    missionId: f.missionId,
    actor: 'MissionController',
    objectKind: 'mission',
    objectId: f.missionId,
    event,
    before: null,
    after
  })
}
function observed(f: Fixture, fields: Fields, event = 'mission.review_observed') {
  row(f, event, { approvalId: f.approval.id, provider: 'github', number: 7, ...fields })
}
async function fixture() {
  const f = await remoteDeliveryFixture()
  fixtures.push(f)
  expect(f.db).toBeInstanceOf(OrchestrationDb)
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
  observed(f, { url: address, verified: true }, 'mission.review_opened')
  return f
}
async function summary(f: Fixture) {
  const items = await f.pending()
  expect(items).toHaveLength(1)
  expect(items[0]).toMatchObject({ reason: 'awaiting_merge', actions: ['axiom.mission.cancel'] })
  return items[0]?.summary
}

it('an open review shows its checks and its review decision', async () => {
  const f = await fixture()
  for (const [checks, sentence] of [
    ['pending', ' Its checks are still running.'],
    ['success', ' Its checks passed.'],
    ['failure', ` Its checks failed.${resolve}`],
    ['neutral', '']
  ]) {
    observed(f, { state: 'open', checks })
    expect(await summary(f)).toBe(original + opened + sentence)
  }
  for (const [reviewDecision, sentence] of [
    ['APPROVED', ' It is approved.'],
    ['CHANGES_REQUESTED', ` A reviewer requested changes.${resolve}`],
    ['REVIEW_REQUIRED', ' A review is still required.']
  ]) {
    observed(f, { state: 'open', reviewDecision })
    expect(await summary(f)).toBe(original + opened + sentence)
  }
  observed(f, { state: 'open' })
  expect(await summary(f)).toBe(original + opened)
})

it('failed checks a requested change and a conflict say what a person can do', async () => {
  const f = await fixture()
  const cases: { fields: Fields; text: string }[] = [
    { fields: { checks: 'failure' }, text: ' Its checks failed.' },
    { fields: { reviewDecision: 'CHANGES_REQUESTED' }, text: ' A reviewer requested changes.' },
    { fields: { mergeable: 'CONFLICTING' }, text: ' It conflicts with the target branch.' },
    {
      fields: { checks: 'failure', reviewDecision: 'CHANGES_REQUESTED', mergeable: 'CONFLICTING' },
      text: ' Its checks failed. A reviewer requested changes. It conflicts with the target branch.'
    }
  ]
  for (const { fields, text } of cases) {
    observed(f, { state: 'open', ...fields })
    expect(await summary(f)).toBe(original + opened + text + resolve)
  }
})

it('a draft a closed and a merged review are named as such', async () => {
  const f = await fixture()
  for (const provider of ['github', 'gitlab']) {
    const label = provider === 'gitlab' ? 'merge request' : 'pull request'
    for (const url of [address, null]) {
      observed(f, { provider, url, verified: false }, 'mission.review_opened')
      const location = url ? ` at ${url}${note}` : ''
      const number = `#7${url ? '' : note}`
      observed(f, { provider, state: 'draft' })
      expect(await summary(f)).toBe(`${original} A ${label} ${number} is a draft${location}.`)
      observed(f, { provider, state: 'closed' })
      expect(await summary(f)).toBe(
        `${original} The ${label} ${number}${location} was closed without being merged. Reopen it on the hosting platform, or cancel the Mission.`
      )
      observed(f, { provider, state: 'merged' })
      expect(await summary(f)).toBe(`${original} The ${label} ${number}${location} is merged.`)
      expect(f.store.getMission(f.missionId)?.status).toBe('AWAITING_MERGE')
    }
  }
})

it('a review the platform no longer has says so', async () => {
  const f = await fixture()
  observed(f, { verified: false, url: address }, 'mission.review_opened')
  observed(f, { state: 'gone' })
  expect(await summary(f)).toBe(
    `${original} The pull request #7 is no longer what the hosting platform shows for this branch. Check the branch there, or cancel the Mission.`
  )
})

it('an unreadable review shows the word and the instruction', async () => {
  const f = await fixture()
  for (const reason of ['not_signed_in', 'unreadable']) {
    for (const remedy of [null, 'Run gh auth login', 'untrusted! output', 'x'.repeat(81)]) {
      observed(f, { reason, remedy }, 'mission.review_unreadable')
      expect(await summary(f)).toBe(
        `${original}${opened} Its state could not be read (${reason}).${remedy === 'Run gh auth login' ? ` ${remedy}.` : ''}`
      )
    }
  }
})

it('an observation of another approval or another number changes nothing', async () => {
  const f = await fixture()
  const identities: Fields[] = [{ approvalId: 'another-approval' }, { number: 8 }]
  for (const event of ['mission.review_observed', 'mission.review_unreadable']) {
    for (const fields of identities) {
      observed(f, { state: 'closed', reason: 'unreadable', ...fields }, event)
      expect(await summary(f)).toBe(original + opened)
    }
  }
})

it('a malformed observation row keeps the sentence of the opened review', async () => {
  const f = await fixture()
  const malformed: Parameters<typeof row>[2][] = [
    { approvalId: f.approval.id, number: 7, state: 'future_state' },
    { approvalId: f.approval.id, state: 'closed' },
    'not an object'
  ]
  for (const after of malformed) {
    row(f, 'mission.review_observed', after)
    expect(await summary(f)).toBe(original + opened)
  }
})
