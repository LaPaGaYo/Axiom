import { expect, vi } from 'vitest'
import { getForgeProviderById, type ForgeProvider } from '../../source-control/forge-provider'
import { isProviderAuthenticated } from '../../source-control/hosted-review-creation-provider'
import type { HostedReviewCreationProvider } from '../../../shared/hosted-review-creation-providers'

const unexpected: string[] = []
function unarranged(operation: string): never {
  unexpected.push(operation)
  throw new Error('Unarranged fake provider operation')
}
export function fakeProvider(id: HostedReviewCreationProvider = 'github') {
  return {
    id,
    supportsReviewCreation: true,
    resolveRepository: vi.fn<ForgeProvider['resolveRepository']>(() => unarranged('resolve')),
    getReviewForBranch: vi.fn<ForgeProvider['getReviewForBranch']>(() => unarranged('branch')),
    getReviewByNumber: vi.fn<ForgeProvider['getReviewByNumber']>(() => unarranged('number')),
    createReview: vi.fn<NonNullable<ForgeProvider['createReview']>>(() => unarranged('create'))
  }
}
export function resetReviewFakes() {
  unexpected.length = 0
  vi.mocked(getForgeProviderById)
    .mockReset()
    .mockImplementation(() => unarranged('provider'))
  vi.mocked(isProviderAuthenticated)
    .mockReset()
    .mockImplementation(() => unarranged('sign-in'))
}
export function assertReviewFakes() {
  expect(unexpected).toEqual([])
}
export function arrangeProvider(id: HostedReviewCreationProvider = 'github') {
  const provider = fakeProvider(id)
  provider.resolveRepository.mockResolvedValue({})
  arrangeProviders(provider)
  vi.mocked(isProviderAuthenticated).mockResolvedValue(true)
  return provider
}
export function arrangeProviders(...providers: ReturnType<typeof fakeProvider>[]) {
  vi.mocked(getForgeProviderById).mockImplementation((requested) => {
    const provider = providers.find((candidate) => candidate.id === requested)
    if (!provider) {
      return unarranged('provider id')
    }
    return provider
  })
}
