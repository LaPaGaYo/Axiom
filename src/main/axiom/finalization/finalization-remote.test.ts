import { afterEach, expect, it, vi } from 'vitest'
import path from 'node:path'
import { OrchestrationDb } from '../../runtime/orchestration/db/orchestration-db'
import { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { remoteRepository } from '../integration/remote-repository.test-support'
import { missionFinalization } from '../read-models/finalization-reads'
import { finalizationFixture, recordHead } from './finalization-fixture.test-support'
import { blockingReportApproval } from './completion-report-fixture.test-support'
import { executeFinalization } from './mission-finalize'

const repositories: Awaited<ReturnType<typeof remoteRepository>>[] = []
const databases: OrchestrationDb[] = []
afterEach(async () => {
  vi.restoreAllMocks()
  for (const db of databases.splice(0)) {
    db.close()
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
async function arrange(r: Awaited<ReturnType<typeof remoteRepository>>, head = r.initial) {
  const db = new OrchestrationDb(':memory:')
  databases.push(db)
  const f = finalizationFixture(db)
  const runtime = new OrcaRuntimeService()
  vi.spyOn(runtime, 'showRepo').mockResolvedValue({
    id: 'repo',
    path: r.repo,
    displayName: 'fixture',
    badgeColor: '',
    addedAt: 0
  })
  await r.git('branch', `axiom/integration/${f.missionId}`, head)
  recordHead(f.store, f.missionId, head)
  f.missions.startFinalization(f.missionId)
  return {
    ...f,
    runtime,
    execute: () => executeFinalization({ ...f, runtime }, f.missionId),
    record: () => missionFinalization(f.store, f.missionId),
    audits: () =>
      f.store
        .listAuditEvents({ missionId: f.missionId })
        .filter((event) => event.event === 'mission.finalization')
  }
}

it('finalization compares with the fetched remote tip and records the target ref', async () => {
  const r = await repository()
  const head = await r.advanceRemote()
  await r.git('fetch', '--no-tags', '--', r.remote, 'refs/heads/main')
  expect(await r.git('rev-parse', 'refs/remotes/origin/main')).toBe(r.initial)
  const f = await arrange(r, head)
  await f.execute()
  expect(f.record()).toMatchObject({
    outcome: 'ready',
    targetHead: head,
    integrationHead: head,
    targetRef: 'refs/remotes/origin/main'
  })
  expect(await r.git('rev-parse', 'refs/remotes/origin/main')).toBe(head)
  expect(await r.git('rev-parse', 'refs/heads/main')).toBe(r.initial)
  const blocked = await arrange(r, head)
  blockingReportApproval(blocked.db, blocked.missionId)
  await blocked.execute()
  expect(blocked.record()).toMatchObject({
    outcome: 'stopped',
    reason: 'completion_gate_failed',
    targetRef: 'refs/remotes/origin/main'
  })
  const raced = await arrange(r, head)
  const put = raced.artifacts.put.bind(raced.artifacts)
  vi.spyOn(raced.artifacts, 'put').mockImplementationOnce(async (input) => {
    const artifact = await put(input)
    recordHead(raced.store, raced.missionId, r.initial)
    return artifact
  })
  await raced.execute()
  expect(raced.record()).toMatchObject({
    outcome: 'stopped',
    reason: 'integration_head_unexpected',
    targetRef: 'refs/remotes/origin/main'
  })
})

it('finalization stops with target_branch_moved when the remote moved and the local branch did not', async () => {
  const r = await repository()
  const f = await arrange(r)
  const head = await r.advanceRemote()
  await f.execute()
  expect(f.record()).toMatchObject({
    outcome: 'stopped',
    reason: 'target_branch_moved',
    targetHead: head,
    integrationHead: r.initial,
    targetRef: 'refs/remotes/origin/main'
  })
  expect(f.store.getMission(f.missionId)?.status).toBe('FINALIZING')
  expect(await r.git('rev-parse', 'refs/heads/main')).toBe(r.initial)
  await f.execute()
  expect(f.audits()).toHaveLength(1)
  const next = await r.advanceRemote()
  await f.execute()
  expect(f.record()).toMatchObject({ targetHead: next, targetRef: 'refs/remotes/origin/main' })
  expect(f.audits()).toHaveLength(2)
})

it('finalization passes over a commit that only the local branch has when there is a counterpart', async () => {
  const r = await repository()
  const f = await arrange(r)
  await r.git('commit', '--allow-empty', '-m', 'Local only')
  const local = await r.git('rev-parse', 'refs/heads/main')
  await f.execute()
  expect(f.record()).toMatchObject({
    outcome: 'ready',
    targetHead: r.initial,
    targetRef: 'refs/remotes/origin/main'
  })
  expect(await r.git('rev-parse', 'refs/heads/main')).toBe(local)
})

it('finalization throws a fixed sentence when the remote cannot be fetched and writes no record', async () => {
  const r = await repository()
  const f = await arrange(r)
  const marker = ['private', 'remote', 'marker'].join('-')
  await r.git('remote', 'set-url', 'origin', path.join(r.root, marker))
  await expect(f.execute()).rejects.toThrow(
    'The remote target could not be fetched during finalization: repository.'
  )
  expect(f.audits()).toEqual([])
  expect(f.record()).toBeUndefined()
  expect(f.store.getMission(f.missionId)?.status).toBe('FINALIZING')
  await r.git('remote', 'set-url', 'origin', r.remote)
  await f.execute()
  expect(f.record()).toMatchObject({ outcome: 'ready', targetRef: 'refs/remotes/origin/main' })
})

it('finalization writes the record of today when there is no counterpart', async () => {
  for (const mode of ['no-remote', 'missing-fallback']) {
    const r = await repository()
    if (mode === 'no-remote') {
      await r.git('remote', 'remove', 'origin')
    } else {
      await r.git('branch', '--unset-upstream', 'main')
      await r.remoteGit('branch', 'other', r.initial)
      await r.remoteGit('symbolic-ref', 'HEAD', 'refs/heads/other')
      await r.remoteGit('branch', '-d', 'main')
    }
    const f = await arrange(r)
    await f.execute()
    expect(f.audits()[0].after).toEqual({
      outcome: 'ready',
      targetBranch: 'main',
      targetHead: r.initial,
      integrationHead: r.initial,
      gate: expect.any(Array),
      reportArtifactId: expect.any(String),
      reportSha256: expect.any(String)
    })
    expect(f.record()).not.toHaveProperty('targetRef')
  }
})

it('finalization records target_branch_not_found with the target ref when the configured upstream is gone', async () => {
  const r = await repository()
  await r.remoteGit('branch', 'topic', r.initial)
  await r.git('config', 'branch.main.merge', 'refs/heads/topic')
  await r.git('fetch', '--no-tags', '--', 'origin', '+refs/heads/topic:refs/remotes/origin/topic')
  await r.remoteGit('branch', '-d', 'topic')
  const f = await arrange(r)
  await f.execute()
  expect(f.audits()[0].after).toEqual({
    outcome: 'stopped',
    reason: 'target_branch_not_found',
    targetBranch: 'main',
    integrationHead: r.initial,
    targetRef: 'refs/remotes/origin/topic'
  })
  expect(await r.git('rev-parse', 'refs/remotes/origin/topic')).toBe(r.initial)
  expect(f.store.getMission(f.missionId)?.status).toBe('FINALIZING')
})
