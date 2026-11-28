import { afterEach, expect, it } from 'vitest'
import { remoteRepository } from '../integration/remote-repository.test-support'
import { ensureIntegrationBase } from './integration-base'

const repositories: Awaited<ReturnType<typeof remoteRepository>>[] = []
afterEach(async () => {
  for (const repo of repositories.splice(0)) {
    await repo.cleanup()
  }
})

it('builds the integration branch on a given commit and reuses it only below that commit', async () => {
  const r = await remoteRepository()
  repositories.push(r)
  const remoteHead = await r.advanceRemote()
  await r.git('fetch', '--no-tags', '--', 'origin', '+refs/heads/main:refs/remotes/origin/main')
  const input = {
    repoPath: r.repo,
    targetBranch: 'main',
    missionId: 'remote-base',
    target: remoteHead
  }
  expect(await ensureIntegrationBase(input)).toEqual({ sha: remoteHead, created: true })
  expect(await r.git('rev-parse', 'refs/heads/main')).toBe(r.initial)
  expect(await ensureIntegrationBase(input)).toEqual({ sha: remoteHead, created: false })
  await expect(ensureIntegrationBase({ ...input, target: r.initial })).rejects.toMatchObject({
    code: 'integration_base_unavailable'
  })
  expect(await ensureIntegrationBase({ ...input, target: 'refs/remotes/origin/main' })).toEqual({
    sha: remoteHead,
    created: false
  })
  expect(await r.git('config', '--get-regexp', '^branch.main.')).toContain(
    'branch.main.remote origin'
  )
  expect(
    await r.git('for-each-ref', '--format=%(upstream)', 'refs/heads/axiom/integration/remote-base')
  ).toBe('')
})
