import type * as ReviewCreation from '../../source-control/hosted-review-creation-provider'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { reviewCandidates, selectReviewProvider } from './review-gate'
import { getForgeProviderById } from '../../source-control/forge-provider'
import { isProviderAuthenticated } from '../../source-control/hosted-review-creation-provider'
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
beforeEach(resetReviewFakes)
afterEach(assertReviewFakes)

it('a github gitlab or bitbucket address names that provider alone', () => {
  for (const [host, provider] of [
    ['github.com', 'github'],
    ['gitlab.com', 'gitlab'],
    ['bitbucket.org', 'bitbucket']
  ]) {
    for (const address of [
      `git@${host}:example/repository.git`,
      `https://${host}/example/repository.git`
    ]) {
      expect(reviewCandidates(address)).toEqual({ host, providers: [provider] })
    }
  }
  expect(reviewCandidates('ssh://git@ssh.github.com:443/example/repository.git')).toEqual({
    host: 'github.com',
    providers: ['github']
  })
  expect(getForgeProviderById).not.toHaveBeenCalled()
})

it('an Azure DevOps cloud address names azure-devops and a server address names nothing', () => {
  for (const [address, host] of [
    ['https://dev.azure.com/org/project/_git/repository', 'dev.azure.com'],
    ['git@ssh.dev.azure.com:v3/org/project/repository', 'dev.azure.com'],
    ['https://org.visualstudio.com/project/_git/repository', 'org.visualstudio.com']
  ]) {
    expect(reviewCandidates(address)).toEqual({ host, providers: ['azure-devops'] })
  }
  expect(
    reviewCandidates('https://server.example.invalid/collection/project/_git/repository')
  ).toBeUndefined()
})

it('another host is asked as gitlab then github and as gitea only when it is the configured Gitea host', () => {
  const address = 'git@forge.example.invalid:example/repository.git'
  expect(reviewCandidates(address)).toEqual({
    host: 'forge.example.invalid',
    providers: ['gitlab', 'github']
  })
  expect(reviewCandidates(address, 'https://FORGE.example.invalid/api/v1')).toEqual({
    host: 'forge.example.invalid',
    providers: ['gitlab', 'github', 'gitea']
  })
  expect(reviewCandidates(address, 'https://another.example.invalid/api/v1')).toEqual(
    reviewCandidates(address)
  )
  expect(reviewCandidates(address, 'not an address')).toEqual(reviewCandidates(address))
})

it('a path on disk or a file address names no provider', () => {
  for (const address of [
    '/tmp/repository.git',
    '../repository.git',
    'file:///tmp/repository.git',
    'file://ssh.dev.azure.com/v3/org/project/repository'
  ]) {
    expect(reviewCandidates(address)).toBeUndefined()
  }
  expect(getForgeProviderById).not.toHaveBeenCalled()
})

it('the first candidate that resolves the repository is taken and no later one is asked', async () => {
  const provider = arrangeProvider('gitlab')
  const result = await selectReviewProvider(
    '/unused',
    reviewCandidates('https://forge.example.invalid/example/repository.git')
  )
  expect(result).toEqual({ ok: true, provider, id: 'gitlab', host: 'forge.example.invalid' })
  expect(getForgeProviderById).toHaveBeenCalledExactlyOnceWith('gitlab')
  expect(provider.resolveRepository).toHaveBeenCalledExactlyOnceWith({
    repoPath: '/unused',
    executionHostId: 'local'
  })
  const github = arrangeProvider('github')
  const gitea = arrangeProvider('gitea')
  arrangeProviders(provider, github, gitea)
  provider.resolveRepository.mockResolvedValue(null)
  github.resolveRepository.mockResolvedValue(null)
  const candidates = reviewCandidates(
    'https://forge.example.invalid/example/repository',
    'https://forge.example.invalid/api/v1'
  )
  expect(await selectReviewProvider('/unused', candidates)).toMatchObject({ ok: true, id: 'gitea' })
  gitea.resolveRepository.mockResolvedValue(null)
  vi.mocked(isProviderAuthenticated).mockClear()
  expect(await selectReviewProvider('/unused', candidates)).toEqual({
    ok: false,
    reason: 'unsupported_host'
  })
  expect(isProviderAuthenticated).not.toHaveBeenCalled()
})

it('a provider that resolves is asked whether its sign-in is there', async () => {
  arrangeProvider()
  vi.mocked(isProviderAuthenticated).mockResolvedValue(false)
  expect(
    await selectReviewProvider('/unused', reviewCandidates('https://github.com/example/repository'))
  ).toEqual({ ok: false, reason: 'not_signed_in', provider: 'github', remedy: 'Run gh auth login' })
  expect(isProviderAuthenticated).toHaveBeenCalledExactlyOnceWith('github', '/unused', 'local')
})
