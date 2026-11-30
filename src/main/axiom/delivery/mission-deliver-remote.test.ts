import { afterEach, expect, it, vi } from 'vitest'
import { chmod, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { OrchestrationDb } from '../../runtime/orchestration/db/orchestration-db'
import { decided, refused } from '../approval/delivery-decision-rpc.test-support'
import { remoteDeliveryFixture } from './remote-delivery.test-support'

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
async function hook(directory: string, name: string, body = 'exit 1') {
  const file = path.join(directory, 'hooks', name)
  await writeFile(file, `#!/bin/sh\n${body}\n`)
  await chmod(file, 0o755)
  return file
}

it('mission.deliver pushes the integration commit and the Mission waits to be merged', async () => {
  const f = await fixture()
  await f.r.git('config', 'merge.verifySignatures', 'true')
  const result = decided(await f.deliver())
  expect(result.mission.status).toBe('AWAITING_MERGE')
  expect(result.approval).toMatchObject({ status: 'CONSUMED', outcome: 'pushed' })
  expect(await f.r.remoteGit('rev-parse', f.ref)).toBe(f.head)
  expect(await f.r.remoteGit('rev-parse', 'refs/heads/main')).toBe(f.r.initial)
  expect(await f.r.git('rev-parse', 'refs/heads/main')).toBe(f.r.initial)
  expect(f.events('mission.delivery_started').at(-1)?.after).toEqual({
    approvalId: f.approval.id,
    targetBranch: 'main',
    from: f.r.initial,
    to: f.head,
    via: 'desktop',
    remote: 'origin',
    branch: f.branch
  })
  expect(f.events('approval.consumed').at(-1)?.after).toEqual({
    id: f.approval.id,
    inputsHash: f.approval.inputsHash,
    outcome: 'pushed',
    executedAt: result.approval?.executedAt,
    targetBranch: 'main',
    from: f.r.initial,
    to: f.head,
    via: 'desktop',
    remote: 'origin',
    branch: f.branch
  })
  expect(f.events('mission.status').at(-1)?.after).toMatchObject({
    status: 'AWAITING_MERGE',
    reason: 'pushed'
  })
})

it('the push sets no upstream and sends no tag and runs no repository hook', async () => {
  const f = await fixture()
  await f.r.git('config', 'push.followTags', 'true')
  await f.r.git('tag', '-a', 'delivery-tag', '-m', 'Annotated delivery tag', f.head)
  await hook(path.join(f.r.repo, '.git'), 'pre-push')
  expect(decided(await f.deliver()).mission.status).toBe('AWAITING_MERGE')
  expect(await f.r.git('for-each-ref', '--format=%(upstream)', f.ref)).toBe('')
  expect(await f.r.git('config', '--list')).not.toContain(`branch.${f.branch}.`)
  expect(await f.r.remoteGit('for-each-ref', '--format=%(refname)', 'refs/tags/')).toBe('')
  expect(await f.r.git('rev-parse', `refs/remotes/origin/${f.branch}`)).toBe(f.head)
})

it('mission.deliver returns to finalization when the remote target moved since finalization', async () => {
  const f = await fixture()
  await f.r.advanceRemote()
  expect(refused(await f.deliver(), 'delivery_inputs_changed').data).toMatchObject({
    reason: 'target_branch_moved'
  })
  expect(f.store.getMission(f.missionId)?.status).toBe('FINALIZING')
  expect(f.store.getApproval(f.approval.id)?.status).toBe('GRANTED')
  expect(await f.r.remoteGit('for-each-ref', '--format=%(refname)', f.ref)).toBe('')
})

it('mission.deliver returns to finalization when the counterpart appeared or vanished since finalization', async () => {
  for (const local of [false, true]) {
    const f = await fixture({ local })
    await f.r.git(
      ...(local ? ['remote', 'rename', 'archive', 'origin'] : ['remote', 'remove', 'origin'])
    )
    expect(refused(await f.deliver(), 'delivery_inputs_changed').data).toMatchObject({
      reason: 'target_remote_changed'
    })
    expect(f.store.getMission(f.missionId)?.status).toBe('FINALIZING')
    expect(f.store.getApproval(f.approval.id)?.status).toBe('GRANTED')
  }
})

it('mission.deliver stops with the failure word when the remote cannot be fetched and the approval stays usable', async () => {
  const f = await fixture()
  await f.r.git('remote', 'set-url', 'origin', path.join(f.r.root, 'absent-repository'))
  expect(refused(await f.deliver(), 'delivery_stopped').data).toMatchObject({
    reason: 'target_remote_unavailable',
    failure: 'repository'
  })
  expect(f.store.getMission(f.missionId)?.status).toBe('READY_FOR_APPROVAL')
  expect(f.store.getApproval(f.approval.id)?.status).toBe('GRANTED')
  await f.r.git('remote', 'set-url', 'origin', f.r.remote)
  expect(decided(await f.deliver()).mission.status).toBe('AWAITING_MERGE')
})

it('mission.deliver stops with push_failed when the remote declines and the same approval delivers afterwards', async () => {
  const f = await fixture()
  const file = await hook(f.r.remote, 'pre-receive')
  expect(refused(await f.deliver(), 'delivery_stopped').data).toEqual({
    ...f.input,
    targetBranch: 'main',
    reason: 'push_failed',
    failure: 'rejected'
  })
  expect(f.events('mission.delivery_stopped').at(-1)?.after).toEqual({
    approvalId: f.approval.id,
    targetBranch: 'main',
    reason: 'push_failed',
    failure: 'rejected',
    via: 'desktop'
  })
  expect(f.store.getMission(f.missionId)?.status).toBe('READY_FOR_APPROVAL')
  expect(f.store.getApproval(f.approval.id)?.status).toBe('GRANTED')
  expect(await f.r.remoteGit('for-each-ref', '--format=%(refname)', f.ref)).toBe('')
  await rm(file)
  expect(decided(await f.deliver()).approval).toMatchObject({
    id: f.approval.id,
    status: 'CONSUMED',
    outcome: 'pushed'
  })
})

it('mission.deliver stops when the remote branch has other commits and forces nothing', async () => {
  const f = await fixture()
  await f.r.git('checkout', '--detach', f.r.initial)
  await f.r.git('commit', '--allow-empty', '-m', 'Other remote work')
  const other = await f.r.git('rev-parse', 'HEAD')
  await f.r.git('push', 'origin', `${other}:${f.ref}`)
  expect(refused(await f.deliver(), 'delivery_stopped').data).toMatchObject({
    reason: 'push_failed',
    failure: 'non_fast_forward'
  })
  expect(await f.r.remoteGit('rev-parse', f.ref)).toBe(other)
  expect(f.store.getApproval(f.approval.id)?.status).toBe('GRANTED')
})

it('mission.deliver completes without a push when the remote target already holds the integration commit', async () => {
  const f = await fixture({ upToDate: true })
  const result = decided(await f.deliver())
  expect(result.mission.status).toBe('COMPLETED')
  expect(result.approval).toMatchObject({ status: 'CONSUMED', outcome: 'up_to_date' })
  expect(await f.r.remoteGit('for-each-ref', '--format=%(refname)', f.ref)).toBe('')
  expect(await f.r.git('rev-parse', 'refs/heads/main')).toBe(f.r.initial)
  expect(f.events('mission.delivery_started')).toEqual([])
})

it('a delivery repeated after an interrupted one pushes the same commit again and settles', async () => {
  const f = await fixture()
  await f.r.git('push', 'origin', `${f.head}:${f.ref}`)
  expect(f.store.getMission(f.missionId)?.status).toBe('READY_FOR_APPROVAL')
  expect(decided(await f.deliver()).approval).toMatchObject({
    status: 'CONSUMED',
    outcome: 'pushed'
  })
  expect(await f.r.remoteGit('rev-parse', f.ref)).toBe(f.head)
})

it('a repository with another remote but no counterpart is delivered locally', async () => {
  const f = await fixture({ local: true })
  expect(f.record?.targetRef).toBeUndefined()
  expect(decided(await f.deliver()).approval).toMatchObject({
    status: 'CONSUMED',
    outcome: 'fast_forwarded'
  })
  expect(await f.r.git('rev-parse', 'refs/heads/main')).toBe(f.head)
  expect(await f.r.remoteGit('rev-parse', 'refs/heads/main')).toBe(f.r.initial)
  expect(await f.r.remoteGit('for-each-ref', '--format=%(refname)', f.ref)).toBe('')
})

it('nothing git printed leaves a failed delivery but the failure word', async () => {
  const f = await fixture()
  const marker = 'private-remote-output-marker'
  await hook(f.r.remote, 'pre-receive', `echo ${marker} >&2\nexit 1`)
  const logs = [vi.spyOn(console, 'log'), vi.spyOn(console, 'warn'), vi.spyOn(console, 'error')]
  const response = await f.deliver()
  expect(refused(response, 'delivery_stopped').data).toMatchObject({
    reason: 'push_failed',
    failure: 'rejected'
  })
  for (const value of [response, f.events(), logs.flatMap((log) => log.mock.calls)]) {
    expect(JSON.stringify(value)).not.toContain(marker)
    expect(JSON.stringify(value)).not.toContain(f.r.remote)
  }
})
