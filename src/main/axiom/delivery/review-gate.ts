import { parseHostedRemote } from '../../git/hosted-remote-url'
import { parseAzureDevOpsRepoRef } from '../../azure-devops/repository-ref'
import { parseGiteaRepoRef } from '../../gitea/repository-ref'
import { getForgeProviderById, type ForgeProvider } from '../../source-control/forge-provider'
import {
  isProviderAuthenticated,
  reviewCopy
} from '../../source-control/hosted-review-creation-provider'
import type { HostedReviewCreationProvider } from '../../../shared/hosted-review-creation-providers'
import { readIntegrationGit } from '../integration/integration-merge'
import type { ReviewUnavailable } from './review-write'

type Candidates = { host: string; providers: HostedReviewCreationProvider[] }
type Gate =
  | { ok: true; provider: ForgeProvider; id: HostedReviewCreationProvider; host: string }
  | ({ ok: false } & ReviewUnavailable)

export function reviewCandidates(address: string, giteaAddress?: string): Candidates | undefined {
  // The kernel Azure parser recognizes its SSH host before checking the URL scheme.
  if (address.trim().toLowerCase().startsWith('file:')) {
    return undefined
  }
  const hosted = parseHostedRemote(address)
  if (hosted) {
    return { host: hosted.host, providers: [hosted.provider] }
  }
  const azure = parseAzureDevOpsRepoRef(address)
  if (azure) {
    return azure.host === 'dev.azure.com' || azure.host.endsWith('.visualstudio.com')
      ? { host: azure.host, providers: ['azure-devops'] }
      : undefined
  }
  const other = parseGiteaRepoRef(address)
  if (!other) {
    return
  }
  const providers: HostedReviewCreationProvider[] = ['gitlab', 'github']
  try {
    if (giteaAddress && new URL(giteaAddress).hostname.toLowerCase() === other.host) {
      providers.push('gitea')
    }
  } catch {
    /* An invalid configured address grants no host. */
  }
  return { host: other.host, providers }
}

export async function selectReviewProvider(
  repoPath: string,
  candidates?: Candidates
): Promise<Gate> {
  let resolved: HostedReviewCreationProvider | undefined
  try {
    for (const id of candidates?.providers ?? []) {
      const provider = getForgeProviderById(id)
      if (!(await provider.resolveRepository({ repoPath, executionHostId: 'local' }))) {
        continue
      }
      resolved = id
      if (!(await isProviderAuthenticated(id, repoPath, 'local'))) {
        return {
          ok: false,
          reason: 'not_signed_in',
          provider: id,
          remedy: reviewCopy(id).authInstruction
        }
      }
      if (candidates) {
        return { ok: true, id, provider, host: candidates.host }
      }
    }
    return { ok: false, reason: 'unsupported_host' }
  } catch {
    return { ok: false, reason: 'unknown', ...(resolved ? { provider: resolved } : {}) }
  }
}

export async function reviewGate(repoPath: string, remote: string): Promise<Gate> {
  if (remote !== 'origin') {
    return { ok: false, reason: 'remote_not_origin' }
  }
  let address = ''
  try {
    address = await readIntegrationGit(repoPath, ['remote', 'get-url', 'origin'], true)
  } catch {
    /* An unreadable address names no provider. */
  }
  return selectReviewProvider(
    repoPath,
    reviewCandidates(address, process.env.ORCA_GITEA_API_BASE_URL)
  )
}
