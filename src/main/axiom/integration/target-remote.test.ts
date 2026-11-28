import { afterEach, expect, it, vi } from 'vitest'
import path from 'node:path'
import * as runner from '../../git/runner'
import * as reads from './integration-merge'
import { remoteGit, remoteRepository } from './remote-repository.test-support'
import { resolveTargetRemote } from './target-remote'
import { fetchTargetRemote } from './target-remote-fetch'
import { GIT_FETCH_SKIP_AUTO_MAINTENANCE_CONFIG_ARGS } from '../../../shared/git-fetch-auto-maintenance'

const repositories: Awaited<ReturnType<typeof remoteRepository>>[] = []
afterEach(async () => {
  vi.restoreAllMocks()
  for (const r of repositories.splice(0)) {
    await r.cleanup()
  }
})
async function fixture() {
  const r = await remoteRepository()
  repositories.push(r)
  return r
}
const origin = {
  remote: 'origin',
  branch: 'main',
  ref: 'refs/remotes/origin/main',
  configured: true
}

it('resolves the configured upstream of the target branch as its remote counterpart', async () => {
  const r = await fixture()
  await r.git('branch', 'target', r.initial)
  await r.git('config', 'branch.target.remote', 'origin')
  await r.git('config', 'branch.target.merge', 'refs/heads/elsewhere')
  const read = vi.spyOn(reads, 'readIntegrationGit')
  expect(await resolveTargetRemote(r.repo, 'target')).toEqual({
    ...origin,
    branch: 'elsewhere',
    ref: 'refs/remotes/origin/elsewhere'
  })
  expect(read).toHaveBeenCalledExactlyOnceWith(
    r.repo,
    [
      'for-each-ref',
      '--format=%(refname)%00%(upstream)%00%(upstream:remotename)%00%(upstream:remoteref)',
      'refs/heads/target'
    ],
    true
  )
  await r.git('config', 'remote.origin.fetch', '+refs/heads/*:refs/custom/*')
  expect(await resolveTargetRemote(r.repo, 'target')).toBeNull()
})

it('falls back to origin with the same branch name when no upstream is configured', async () => {
  const r = await fixture()
  await r.git('branch', '--unset-upstream', 'main')
  expect(await resolveTargetRemote(r.repo, 'main')).toEqual({ ...origin, configured: false })
  await r.git('config', 'branch.main.remote', 'not-configured')
  await r.git('config', 'branch.main.merge', 'refs/heads/other')
  expect(await resolveTargetRemote(r.repo, 'main')).toEqual({ ...origin, configured: false })
})

it('finds no remote counterpart without remotes and when the upstream is a local branch', async () => {
  const r = await fixture()
  await r.git('branch', 'local', r.initial)
  await r.git('config', 'branch.main.remote', '.')
  await r.git('config', 'branch.main.merge', 'refs/heads/local')
  expect(await resolveTargetRemote(r.repo, 'main')).toBeNull()
  await r.git('remote', 'remove', 'origin')
  expect(await resolveTargetRemote(r.repo, 'local')).toBeNull()
  await r.git('remote', 'add', 'elsewhere', r.remote)
  expect(await resolveTargetRemote(r.repo, 'local')).toBeNull()
})

it('ignores a branch below the target name when the target branch itself is absent', async () => {
  const r = await fixture()
  await r.git('branch', 'absent/child', r.initial)
  const read = vi.spyOn(reads, 'readIntegrationGit')
  expect(await resolveTargetRemote(r.repo, 'absent')).toBeNull()
  expect(read).toHaveBeenCalledTimes(1)
})

it('reads a target branch name with a vertical bar and takes a wildcard upstream as no counterpart', async () => {
  const read = vi.spyOn(reads, 'readIntegrationGit')
  const line = (...fields: string[]) => `${fields.join('\0')}\n`
  read.mockResolvedValueOnce(
    line('refs/heads/a|b', 'refs/remotes/o|p/a|b', 'o|p', 'refs/heads/a|b')
  )
  expect(await resolveTargetRemote('/repository', 'a|b')).toEqual({
    remote: 'o|p',
    branch: 'a|b',
    ref: 'refs/remotes/o|p/a|b',
    configured: true
  })
  read.mockResolvedValueOnce(
    line('refs/heads/main', 'refs/remotes/origin/*', 'origin', 'refs/heads/*')
  )
  expect(await resolveTargetRemote('/repository', 'main')).toBeNull()
  expect(read).toHaveBeenCalledTimes(2)
})

it('fetches only the counterpart branch and no tags and leaves the local branch alone', async () => {
  const r = await fixture()
  const head = await r.advanceRemote()
  await r.remoteGit('branch', 'unrelated', head)
  await r.remoteGit('tag', 'remote-tag', head)
  const run = vi.spyOn(runner, 'gitExecFileAsync')
  expect(await fetchTargetRemote(r.repo, origin)).toEqual({ status: 'fetched', head })
  expect(await fetchTargetRemote(r.repo, origin)).toEqual({ status: 'fetched', head })
  const fetches = run.mock.calls.filter(([args]) => args.includes('fetch'))
  expect(fetches).toHaveLength(2)
  for (const [args, options] of fetches) {
    expect(args.slice(2)).toEqual([
      ...GIT_FETCH_SKIP_AUTO_MAINTENANCE_CONFIG_ARGS,
      'fetch',
      '--no-tags',
      '--no-recurse-submodules',
      '--',
      'origin',
      '+refs/heads/main:refs/remotes/origin/main'
    ])
    expect(args[0]).toBe('-c')
    expect(options).toMatchObject({ timeout: 60_000 })
    expect(options?.env ?? {}).not.toHaveProperty('GIT_CEILING_DIRECTORIES')
  }
  const read = vi.spyOn(reads, 'readIntegrationGit')
  run.mockRejectedValueOnce(
    Object.assign(new Error("fatal: Unable to create 'fixture.lock': File exists."), { code: 128 })
  )
  expect(await fetchTargetRemote(r.repo, origin)).toEqual({ status: 'fetched', head })
  expect(run.mock.calls.filter(([args]) => args.includes('fetch'))).toHaveLength(4)
  expect(read).toHaveBeenCalledExactlyOnceWith(
    r.repo,
    ['rev-parse', '--verify', 'refs/remotes/origin/main^{commit}'],
    true
  )
  expect(await r.git('rev-parse', 'refs/heads/main')).toBe(r.initial)
  expect(
    await r.git(
      'for-each-ref',
      '--format=%(refname)',
      'refs/tags/',
      'refs/remotes/origin/unrelated'
    )
  ).toBe('')
})

it('answers missing when the remote lacks the branch and does not read the stale tracking ref', async () => {
  const r = await fixture()
  await r.git('fetch', '--no-tags', '--', 'origin', '+refs/heads/main:refs/remotes/origin/gone')
  const read = vi.spyOn(reads, 'readIntegrationGit')
  expect(
    await fetchTargetRemote(r.repo, { ...origin, branch: 'gone', ref: 'refs/remotes/origin/gone' })
  ).toEqual({ status: 'missing' })
  expect(read).not.toHaveBeenCalled()
  expect(await r.git('rev-parse', 'refs/remotes/origin/gone')).toBe(r.initial)
})

it('answers a failure and never missing when the remote cannot be reached', async () => {
  const r = await fixture()
  const marker = ['private', 'remote', 'marker'].join('-')
  await r.git('remote', 'set-url', 'origin', path.join(r.root, marker))
  const result = await fetchTargetRemote(r.repo, origin)
  expect(result).toEqual({ status: 'failed', failure: 'repository' })
  expect(JSON.stringify(result)).not.toContain(marker)
  expect(JSON.stringify(result)).not.toContain(r.root)
  const run = vi.spyOn(runner, 'gitExecFileAsync')
  for (const [error, failure] of [
    [new runner.GitCommandTimeoutError(60_000), 'timeout'],
    [
      Object.assign(new Error(marker), { stderr: `fatal: Authentication failed for ${marker}` }),
      'authentication'
    ],
    [
      Object.assign(new Error(marker), { stderr: `ssh: Could not resolve hostname ${marker}` }),
      'unreachable'
    ],
    [
      Object.assign(new Error(marker), { stderr: `fatal: bad object refs/${marker}` }),
      'local_reference'
    ],
    [
      Object.assign(new Error(marker), { stderr: `error: cannot lock ref refs/${marker}` }),
      'reference_lock'
    ],
    [Object.assign(new Error(marker), { stderr: `remote: ${marker}` }), 'unknown']
  ] as const) {
    run.mockRejectedValueOnce(error)
    const answer = await fetchTargetRemote(r.repo, origin)
    expect(answer).toEqual({ status: 'failed', failure })
    expect(JSON.stringify(answer)).not.toContain(marker)
  }
})

it('fetches from a remote whose name looks like an option', async () => {
  const r = await fixture()
  const head = await r.advanceRemote()
  await r.git('config', 'remote.-option.url', r.remote)
  await r.git('config', 'remote.-option.fetch', '+refs/heads/*:refs/remotes/-option/*')
  await r.git('config', 'branch.main.remote', '-option')
  const counterpart = await resolveTargetRemote(r.repo, 'main')
  expect(counterpart).toEqual({ ...origin, remote: '-option', ref: 'refs/remotes/-option/main' })
  if (!counterpart) {
    throw new Error('Missing counterpart')
  }
  expect(await fetchTargetRemote(r.repo, counterpart)).toEqual({ status: 'fetched', head })
  expect(await remoteGit(r.repo, 'rev-parse', 'refs/heads/main')).toBe(r.initial)
})
