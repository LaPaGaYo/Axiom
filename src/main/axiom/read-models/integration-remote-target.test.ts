import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MissionResponseSchema } from '../../../shared/axiom-contract/mission-params'
import { pendingFixture, type PendingFixture } from './pending-fixture.test-support'
import { missionIntegration } from './integration-reads'

let f: PendingFixture
const head = '1'.repeat(40)
const remoteTarget = {
  remote: 'origin',
  branch: 'release',
  head: '2'.repeat(40),
  ahead: 2,
  behind: 3
}
const recordedTarget = {
  ...remoteTarget,
  ref: 'refs/remotes/origin/release',
  acknowledgedLocalAhead: true
}
beforeEach(() => {
  f = pendingFixture()
})
afterEach(async () => {
  await f.close()
  vi.restoreAllMocks()
})
const read = () => missionIntegration(f.store, f.missionId)
const base = (target: Parameters<PendingFixture['audit']>[3] = recordedTarget) =>
  f.audit('mission', f.missionId, 'integration.base_created', { sha: head, target })

it('the mission show carries the remote target of its latest base event', async () => {
  base({ ...recordedTarget, branch: 'old' })
  f.audit('mission', f.missionId, 'integration.base_reused', { sha: head, target: recordedTarget })
  const response = await f.call('axiom.mission.show', { missionId: f.missionId })
  expect(response).toMatchObject({ ok: true, result: { integration: { remoteTarget } } })
  if (!response.ok) {
    throw new Error(response.error.code)
  }
  expect(MissionResponseSchema.parse(response.result).integration).toEqual({
    branch: `axiom/integration/${f.missionId}`,
    recordedHead: head,
    remoteTarget
  })
})

it('the remote target keeps neither the tracking ref nor the acknowledgement', () => {
  base()
  expect(read()?.remoteTarget).toEqual(remoteTarget)
  expect(read()?.remoteTarget).not.toHaveProperty('ref')
  expect(read()?.remoteTarget).not.toHaveProperty('acknowledgedLocalAhead')
})

it('a promoted batch moves the head but keeps the remote target', () => {
  base()
  const mergeCommit = '3'.repeat(40)
  f.audit('integration_batch', 'batch', 'integration.batch_promoted', { mergeCommit })
  expect(read()).toMatchObject({ recordedHead: mergeCommit, remoteTarget })
})

it('a base event of another Mission leaves the remote target alone', () => {
  base()
  f.audit('mission', 'another-mission', 'integration.base_reused', {
    sha: '3'.repeat(40),
    target: { ...recordedTarget, branch: 'other' }
  })
  expect(read()).toMatchObject({ recordedHead: head, remoteTarget })
  f.audit('task', f.missionId, 'integration.base_reused', {
    sha: head,
    target: { ...recordedTarget, branch: 'task' }
  })
  expect(read()?.remoteTarget).toEqual(remoteTarget)
})

it('a later base event without a target clears the remote target', () => {
  base()
  expect(read()?.remoteTarget).toEqual(remoteTarget)
  f.audit('mission', f.missionId, 'integration.base_reused', { sha: head })
  expect(read()).not.toHaveProperty('remoteTarget')
  base()
  f.audit('mission', f.missionId, 'integration.base_reused', {
    sha: head,
    target: { ...recordedTarget, ahead: -1 }
  })
  expect(read()).not.toHaveProperty('remoteTarget')
})

it('a malformed recorded target is left out', () => {
  expect(read()).toBeUndefined()
  for (const target of [
    null,
    [],
    'invalid',
    {},
    { ...recordedTarget, remote: '' },
    { ...recordedTarget, branch: '' },
    { ...recordedTarget, head: 'invalid' },
    { ...recordedTarget, ahead: -1 },
    { ...recordedTarget, behind: 1.5 }
  ]) {
    base(target)
    expect(read()).toEqual({ branch: `axiom/integration/${f.missionId}`, recordedHead: head })
  }
  f.audit('mission', f.missionId, 'integration.base_reused', {
    sha: 'invalid',
    target: recordedTarget
  })
  expect(read()).toBeUndefined()
})

it('the mission integration scans the audit list of the Mission once', () => {
  base()
  const scans = vi.spyOn(f.store, 'listAuditEvents')
  read()
  expect(scans).toHaveBeenCalledTimes(1)
  expect(scans).toHaveBeenCalledWith({ missionId: f.missionId })
})
