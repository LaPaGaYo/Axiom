import type * as ReviewCreation from '../../source-control/hosted-review-creation-provider'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { OrchestrationDb } from '../../runtime/orchestration/db/orchestration-db'
import { getForgeProviderById } from '../../source-control/forge-provider'
import {
  isProviderAuthenticated,
  reviewCopy
} from '../../source-control/hosted-review-creation-provider'
import type { CreateHostedReviewErrorCode } from '../../../shared/hosted-review'
import { sha256 } from '../artifacts/artifact-store'
import { reviewText } from './review-text'
import { reviewStepFixture } from './review-step.test-support'
import { assertFencedReview } from './review-fence.test-support'
import {
  arrangeProvider,
  arrangeProviders,
  assertReviewFakes,
  resetReviewFakes
} from './review-provider.test-support'

vi.mock('../../source-control/forge-provider', () => ({ getForgeProviderById: vi.fn() }))
vi.mock('../../source-control/hosted-review-creation-provider', async (importOriginal) => ({
  ...(await importOriginal<typeof ReviewCreation>()),
  isProviderAuthenticated: vi.fn()
}))
const fixtures: Awaited<ReturnType<typeof reviewStepFixture>>[] = []
beforeEach(resetReviewFakes)
afterEach(async () => {
  assertReviewFakes()
  vi.restoreAllMocks()
  for (const f of fixtures.splice(0)) {
    await f.cleanup()
  }
})
async function fixture(address?: string) {
  const f = await reviewStepFixture(address)
  fixtures.push(f)
  expect(f.db).toBeInstanceOf(OrchestrationDb)
  return f
}
const success = {
  ok: true,
  number: 7,
  url: 'https://github.com/example/repository/pull/7'
} as const

it('a counterpart on a remote other than origin opens nothing and says why', async () => {
  const f = await fixture()
  f.args.target.remote = 'upstream'
  await f.run()
  expect(f.rows()[0]?.after).toEqual({
    approvalId: f.args.input.approvalId,
    reason: 'remote_not_origin',
    via: 'desktop'
  })
  expect(getForgeProviderById).not.toHaveBeenCalled()
})

it('an origin no provider takes opens nothing and starts no provider', async () => {
  const f = await fixture('/tmp/repository.git')
  const read = vi.spyOn(f.args.artifacts, 'read')
  await f.run()
  expect(f.rows()[0]?.after).toMatchObject({ reason: 'unsupported_host' })
  expect(getForgeProviderById).not.toHaveBeenCalled()
  expect(read).not.toHaveBeenCalled()
})

it('a provider without a sign-in sends nothing and records the instruction of that provider', async () => {
  const f = await fixture('https://gitlab.com/example/repository.git')
  const provider = arrangeProvider('gitlab')
  vi.mocked(isProviderAuthenticated).mockResolvedValue(false)
  await f.run()
  expect(f.rows()[0]?.after).toEqual({
    approvalId: f.args.input.approvalId,
    reason: 'not_signed_in',
    provider: 'gitlab',
    remedy: reviewCopy('gitlab').authInstruction,
    via: 'desktop'
  })
  expect(provider.createReview).not.toHaveBeenCalled()
})

it('a report that no longer matches the approved hash sends nothing', async () => {
  const f = await fixture()
  const provider = arrangeProvider()
  const stored = await f.args.artifacts.read(f.meta.id)
  const read = vi.spyOn(f.args.artifacts, 'read')
  for (const value of [
    { ...stored, content: Buffer.from('other bytes') },
    { ...stored, meta: { ...stored.meta, sha256: sha256('different') } },
    { ...stored, meta: { ...stored.meta, kind: 'evidence' as const } },
    { ...stored, meta: { ...stored.meta, missionId: 'another-mission' } },
    { ...stored, meta: { ...stored.meta, mediaType: 'text/plain' } },
    { ...stored, content: Buffer.from([0xff]) }
  ]) {
    read.mockResolvedValue(value)
    await f.run()
    expect(f.rows().at(-1)?.after).toMatchObject({ reason: 'report_unreadable' })
  }
  read.mockRejectedValue(new Error('private artifact failure'))
  await f.run()
  expect(f.rows().at(-1)?.after).toMatchObject({ reason: 'report_unreadable' })
  expect(provider.createReview).not.toHaveBeenCalled()
})

it('the review runs from the integration branch to the counterpart branch without a draft or a template', async () => {
  const f = await fixture()
  const provider = arrangeProvider()
  provider.createReview.mockResolvedValue(success)
  await f.run()
  const text = reviewText(f.report, f.meta.id, f.meta.sha256)
  expect(provider.createReview).toHaveBeenCalledExactlyOnceWith(
    f.args.repoPath,
    {
      provider: 'github',
      base: 'trunk',
      head: `axiom/integration/${f.args.input.missionId}`,
      title: text.title,
      body: text.body,
      draft: false,
      useTemplate: false
    },
    'local'
  )
  expect(f.rows()).toEqual([
    {
      actor: 'MissionController',
      objectKind: 'mission',
      objectId: f.args.input.missionId,
      before: null,
      event: 'mission.review_opened',
      after: {
        approvalId: f.args.input.approvalId,
        provider: 'github',
        verified: true,
        number: 7,
        url: success.url,
        head: f.args.integrationHead,
        base: 'trunk',
        reused: false,
        bodySha256: sha256(text.body),
        redacted: false,
        via: 'desktop'
      }
    }
  ])
})

it('an existing review of the branch is recorded as reused', async () => {
  const f = await fixture()
  const provider = arrangeProvider()
  provider.createReview.mockResolvedValue({
    ok: false,
    code: 'already_exists',
    error: 'ignored',
    existingReview: success
  })
  await f.run()
  expect(f.rows()[0]?.event).toBe('mission.review_opened')
  expect(f.rows()[0]?.after).toMatchObject({ reused: true, number: 7, url: success.url })
})

it('a secret pattern in the report is redacted in the title and the body before they are sent', async () => {
  const f = await fixture()
  const secret = ['gh', 'p_', 'x'.repeat(36)].join('')
  f.report.goal.objective = `Remove ${secret}`
  f.report.goal.constraints = ['password' + ' = sample', 'EXAMPLE' + '=ordinary']
  const meta = await f.put(f.report)
  f.args.record = {
    ...f.args.record,
    outcome: 'ready',
    reportArtifactId: meta.id,
    reportSha256: meta.sha256
  }
  const provider = arrangeProvider()
  provider.createReview.mockResolvedValue(success)
  await f.run()
  const sent = provider.createReview.mock.calls[0]?.[1]
  expect(sent?.title).toContain('[REDACTED]')
  expect(sent?.body).toContain('[REDACTED]')
  expect(sent?.body).toContain('[redacted:labeled-kv]')
  expect(JSON.stringify(sent)).not.toContain(secret)
  expect(f.rows()[0]?.after).toMatchObject({ redacted: true, bodySha256: sha256(sent?.body ?? '') })
  f.report.tasks = Array.from({ length: 40 }, (_, index) => ({
    ...f.report.tasks[0],
    taskId: `task-${index}`,
    summary: 'EXAMPLE=x\n'.repeat(200)
  }))
  const large = await f.put(f.report)
  f.args.record = {
    ...f.args.record,
    outcome: 'ready',
    reportArtifactId: large.id,
    reportSha256: large.sha256
  }
  await f.run()
  expect(provider.createReview.mock.calls.at(-1)?.[1].body?.length).toBeLessThan(60000)
})

it('an address on another host or with credentials is left out of the record', async () => {
  const f = await fixture()
  const provider = arrangeProvider()
  for (const url of [
    'https://another.invalid/review/7',
    `https://${['sample', 'value'].join(':')}@github.com/example/repository/pull/7`,
    'file:///tmp/review'
  ]) {
    provider.createReview.mockResolvedValue({ ...success, number: -1, url })
    await f.run()
    expect(f.rows().at(-1)?.event).toBe('mission.review_opened')
    expect(f.rows().at(-1)?.after).not.toHaveProperty('url')
    expect(f.rows().at(-1)?.after).not.toHaveProperty('number')
  }
})

it('only github on its own cloud host is recorded as verified', async () => {
  for (const [id, address] of [
    ['github', 'https://enterprise.example.invalid/example/repository.git'],
    ['gitlab', 'https://gitlab.com/example/repository.git']
  ] as const) {
    const f = await fixture(address)
    const provider = arrangeProvider(id)
    if (id === 'github') {
      const gitlab = arrangeProvider('gitlab')
      gitlab.resolveRepository.mockResolvedValue(null)
      arrangeProviders(gitlab, provider)
    }
    provider.createReview.mockResolvedValue(success)
    await f.run()
    expect(f.rows()[0]?.after).toMatchObject({ provider: id, verified: false })
  }
})

it('a failed create leaves one fixed word and nothing the provider said', async () => {
  const f = await fixture()
  const provider = arrangeProvider()
  const codes: [CreateHostedReviewErrorCode, string][] = [
    ['auth_required', 'not_signed_in'],
    ['unsupported_provider', 'unsupported_host'],
    ['validation', 'validation'],
    ['unknown_completion', 'unknown_completion'],
    ['timeout', 'unknown_completion'],
    ['already_exists', 'unknown_completion'],
    ['unknown', 'unknown'],
    ['push_failed', 'unknown']
  ]
  for (const [code, reason] of codes) {
    provider.createReview.mockResolvedValue({ ok: false, code, error: 'private-provider-marker' })
    await f.run()
    expect(f.rows().at(-1)?.event).toBe('mission.review_unavailable')
    expect(f.rows().at(-1)?.after).toEqual({
      approvalId: f.args.input.approvalId,
      provider: 'github',
      reason,
      ...(reason === 'not_signed_in' ? { remedy: reviewCopy('github').authInstruction } : {}),
      via: 'desktop'
    })
  }
  expect(JSON.stringify(f.writes)).not.toContain('private-provider-marker')
})

it('a create that throws leaves the word unknown and does not reach the delivery', async () => {
  const f = await fixture()
  const provider = arrangeProvider()
  provider.createReview.mockRejectedValue(new Error('private-provider-marker'))
  await expect(f.run()).resolves.toBeUndefined()
  expect(f.rows()).toHaveLength(1)
  expect(f.rows()[0]?.event).toBe('mission.review_unavailable')
  expect(f.rows()[0]?.after).toMatchObject({ reason: 'unknown' })
  expect(JSON.stringify(f.writes)).not.toContain('private-provider-marker')
  f.args.write = () => {
    throw new Error('controller refused')
  }
  await expect(f.run()).resolves.toBeUndefined()
  expect(f.rows()).toHaveLength(1)
})

it('a text that ends with a label keeps its closing fence in what is sent', async () => {
  await assertFencedReview(await fixture(), ['Summary', ['to', 'ken:'].join('')].join('\n'))
})

it('a last line that sets a variable to nothing keeps its closing fence in what is sent', async () => {
  await assertFencedReview(await fixture(), ['Summary', ['EXAMPLE', '='].join('')].join('\n'))
})

it('private key markers in two texts do not join their code blocks in what is sent', async () => {
  const marker = (edge: string) => ['-----', edge, ' PRIVATE', ' KEY', '-----'].join('')
  await assertFencedReview(await fixture(), marker('BEGIN'), `${marker('END')}\n${'`'.repeat(4)}\n`)
})
