import { afterEach, expect, it, vi } from 'vitest'
import path from 'node:path'
import { OrchestrationDb } from '../../runtime/orchestration/db/orchestration-db'
import { MissionCreateResponseSchema } from '../../../shared/axiom-contract/mission-params'
import { PlanResponseSchema } from '../../../shared/axiom-contract/plan-params'
import {
  makeProposal,
  provenance
} from '../../../shared/axiom-contract/contract-fixtures.test-support'
import { createParams, rpcFixture } from '../rpc-fixture.test-support'
import { remoteRepository } from '../integration/remote-repository.test-support'
import * as counterpart from '../integration/target-remote'
import * as integration from './integration-base'

const repositories: Awaited<ReturnType<typeof remoteRepository>>[] = []
const fixtures: ReturnType<typeof rpcFixture>[] = []
afterEach(async () => {
  vi.restoreAllMocks()
  for (const f of fixtures.splice(0)) {
    f.db.close()
  }
  for (const r of repositories.splice(0)) {
    await r.cleanup()
  }
})
async function repository() {
  const r = await remoteRepository()
  repositories.push(r)
  return r
}
async function planned(r: Awaited<ReturnType<typeof remoteRepository>>, targetBranch = 'main') {
  const f = rpcFixture()
  fixtures.push(f)
  expect(f.db).toBeInstanceOf(OrchestrationDb)
  vi.mocked(integration.ensureIntegrationBase).mockRestore()
  vi.mocked(counterpart.resolveTargetRemote).mockRestore()
  vi.mocked(f.runtime.showRepo).mockResolvedValue({
    id: 'repo-fixture',
    path: r.repo,
    displayName: 'fixture',
    badgeColor: '',
    addedAt: 0
  })
  const created = await f.call('axiom.mission.create', { ...createParams, targetBranch })
  if (!created.ok) {
    throw new Error(created.error.code)
  }
  const { mission, goalRevision } = MissionCreateResponseSchema.parse(created.result)
  const proposed = await f.call('axiom.plan.propose', {
    missionId: mission.id,
    planRevision: { ...makeProposal(), goalRevisionId: goalRevision.id },
    provenance
  })
  if (!proposed.ok) {
    throw new Error(proposed.error.code)
  }
  const { planRevision } = PlanResponseSchema.parse(proposed.result)
  expect(
    await f.call('axiom.plan.approve', { planRevisionId: planRevision.id, resolver: 'test' })
  ).toMatchObject({ ok: true })
  return {
    ...f,
    missionId: mission.id,
    ref: `refs/heads/axiom/integration/${mission.id}`,
    start: (acknowledgeLocalAhead?: boolean) =>
      f.call('axiom.mission.start', {
        missionId: mission.id,
        ...(acknowledgeLocalAhead === undefined ? {} : { acknowledgeLocalAhead })
      }),
    audits: () => f.store.listAuditEvents({ missionId: mission.id }),
    baseAudits: () =>
      f.store
        .listAuditEvents({ missionId: mission.id })
        .filter((event) =>
          ['integration.base_created', 'integration.base_reused'].includes(event.event)
        )
  }
}

it('mission.start builds the integration branch on the fetched remote tip and leaves the local branch where it was', async () => {
  const r = await repository()
  const head = await r.advanceRemote()
  const f = await planned(r)
  const answer = await f.start()
  expect(await r.git('rev-parse', f.ref)).toBe(head)
  expect(answer).toMatchObject({ ok: true, result: { mission: { status: 'EXECUTING' } } })
  expect(await r.git('rev-parse', 'refs/heads/main')).toBe(r.initial)
  expect(await r.git('rev-parse', 'refs/remotes/origin/main')).toBe(head)
})

it('mission.start records the remote target in the base audit event and nothing new without a counterpart', async () => {
  const r = await repository()
  const head = await r.advanceRemote()
  const f = await planned(r)
  await f.start()
  expect(f.baseAudits()).toMatchObject([
    {
      event: 'integration.base_created',
      after: {
        sha: head,
        target: {
          ref: 'refs/remotes/origin/main',
          remote: 'origin',
          branch: 'main',
          head,
          ahead: 0,
          behind: 1
        }
      }
    }
  ])
  expect(f.baseAudits()[0].after).toEqual({
    sha: head,
    target: {
      ref: 'refs/remotes/origin/main',
      remote: 'origin',
      branch: 'main',
      head,
      ahead: 0,
      behind: 1
    }
  })
  const local = await repository()
  await local.git('remote', 'remove', 'origin')
  const localMission = await planned(local)
  expect(await localMission.start()).toMatchObject({ ok: true })
  expect(localMission.baseAudits()[0].after).toEqual({ sha: local.initial })
})

it('mission.start refuses with target_local_ahead until the caller acknowledges it', async () => {
  const r = await repository()
  const head = await r.advanceRemote()
  await r.git('commit', '--allow-empty', '-m', 'Local only')
  const local = await r.git('rev-parse', 'refs/heads/main')
  const f = await planned(r)
  const before = f.audits()
  expect(await f.start()).toMatchObject({
    ok: false,
    error: {
      code: 'target_local_ahead',
      data: {
        missionId: f.missionId,
        remote: 'origin',
        branch: 'main',
        ahead: 1,
        behind: 1,
        reason:
          'The local target branch has commits absent from the remote; acknowledge their exclusion to start.'
      }
    }
  })
  expect(f.audits()).toEqual(before)
  expect(f.store.getMission(f.missionId)?.status).toBe('PLANNED')
  expect(await r.git('for-each-ref', '--format=%(refname)', f.ref)).toBe('')
  expect(await f.start(false)).toMatchObject({ ok: false, error: { code: 'target_local_ahead' } })
  expect(await f.start(true)).toMatchObject({ ok: true })
  expect(await r.git('rev-parse', f.ref)).toBe(head)
  expect(await r.git('rev-parse', 'refs/heads/main')).toBe(local)
  expect(f.baseAudits()[0].after).toEqual({
    sha: head,
    target: {
      ref: 'refs/remotes/origin/main',
      remote: 'origin',
      branch: 'main',
      head,
      ahead: 1,
      behind: 1,
      acknowledgedLocalAhead: true
    }
  })
})

it('mission.start refuses with target_remote_unavailable when the remote cannot be reached and starts on a later call', async () => {
  const r = await repository()
  const head = await r.advanceRemote()
  const marker = ['private', 'remote', 'marker'].join('-')
  await r.git('remote', 'set-url', 'origin', path.join(r.root, marker))
  const f = await planned(r)
  const before = f.audits()
  const answer = await f.start()
  expect(answer).toMatchObject({
    ok: false,
    error: {
      code: 'target_remote_unavailable',
      data: {
        missionId: f.missionId,
        remote: 'origin',
        branch: 'main',
        failure: 'repository',
        reason: 'The remote target could not be fetched; check remote access and retry.'
      }
    }
  })
  expect(JSON.stringify(answer)).not.toContain(marker)
  expect(JSON.stringify(answer)).not.toContain(r.root)
  expect(f.audits()).toEqual(before)
  expect(f.store.getMission(f.missionId)?.status).toBe('PLANNED')
  expect(await r.git('for-each-ref', '--format=%(refname)', f.ref)).toBe('')
  await r.git('remote', 'set-url', 'origin', r.remote)
  expect(await f.start()).toMatchObject({ ok: true })
  expect(await r.git('rev-parse', f.ref)).toBe(head)
})

it('mission.start refuses with target_remote_branch_missing when the configured upstream is gone', async () => {
  const r = await repository()
  await r.remoteGit('branch', 'topic', r.initial)
  await r.git('fetch', '--no-tags', '--', 'origin', '+refs/heads/topic:refs/remotes/origin/topic')
  await r.git('branch', '--track', 'topic', 'refs/remotes/origin/topic')
  await r.remoteGit('branch', '-d', 'topic')
  const f = await planned(r, 'topic')
  const before = f.audits()
  expect(await f.start()).toMatchObject({
    ok: false,
    error: {
      code: 'target_remote_branch_missing',
      data: {
        missionId: f.missionId,
        remote: 'origin',
        branch: 'topic',
        reason:
          'The configured upstream branch no longer exists on the remote; restore it or correct the upstream and retry.'
      }
    }
  })
  expect(f.audits()).toEqual(before)
  expect(f.store.getMission(f.missionId)?.status).toBe('PLANNED')
  expect(await r.git('for-each-ref', '--format=%(refname)', f.ref)).toBe('')
  expect(await r.git('rev-parse', 'refs/remotes/origin/topic')).toBe(r.initial)
})

it('mission.start takes the local branch when origin lacks the branch and refuses a target without a local branch', async () => {
  const r = await repository()
  await r.git('branch', 'local-only', r.initial)
  const local = await planned(r, 'local-only')
  expect(await local.start()).toMatchObject({ ok: true })
  expect(await r.git('rev-parse', local.ref)).toBe(r.initial)
  expect(local.baseAudits()[0].after).toEqual({ sha: r.initial })
  await r.git('branch', 'absent/child', r.initial)
  await r.remoteGit('branch', 'absent', r.initial)
  const absent = await planned(r, 'absent')
  expect(await absent.start()).toMatchObject({
    ok: false,
    error: { code: 'target_branch_not_found' }
  })
  expect(absent.baseAudits()).toEqual([])
  expect(await r.git('for-each-ref', '--format=%(refname)', 'refs/remotes/origin/absent')).toBe('')
})
