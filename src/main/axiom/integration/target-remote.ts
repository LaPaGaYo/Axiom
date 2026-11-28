import { OrchestrationError } from '../../runtime/orchestration/orchestration-error'
import { readIntegrationGit } from './integration-merge'

export type TargetRemote = { remote: string; branch: string; ref: string; configured: boolean }

export function targetReadUnavailable() {
  return new OrchestrationError(
    'integration_base_unavailable',
    'Cannot read the Mission target; check the local repository and retry.'
  )
}

export async function resolveTargetRemote(
  cwd: string,
  targetBranch: string
): Promise<TargetRemote | null> {
  try {
    const local = `refs/heads/${targetBranch}`
    const output = await readIntegrationGit(
      cwd,
      [
        'for-each-ref',
        '--format=%(refname)%00%(upstream)%00%(upstream:remotename)%00%(upstream:remoteref)',
        local
      ],
      true
    )
    // A literal pattern also matches descendants; only the exact local target counts.
    // NUL separates the fields because branch and remote names may contain any visible separator.
    const entry = output
      .split('\n')
      .map((line) => line.split('\0'))
      .find(([ref]) => ref === local)
    if (!entry) {
      return null
    }
    const [, ref, remote, remoteRef] = entry
    if (remote === '.') {
      return null
    }
    if (remote && remoteRef.startsWith('refs/heads/')) {
      // A wildcard merge value names no single branch; fetching it would bring every branch.
      return ref.startsWith('refs/remotes/') && !ref.includes('*') && !remoteRef.includes('*')
        ? { remote, branch: remoteRef.slice('refs/heads/'.length), ref, configured: true }
        : null
    }
    if (ref || remote || remoteRef) {
      return null
    }
    const remotes = await readIntegrationGit(cwd, ['remote'], true)
    return remotes.split(/\r?\n/).includes('origin')
      ? {
          remote: 'origin',
          branch: targetBranch,
          ref: `refs/remotes/origin/${targetBranch}`,
          configured: false
        }
      : null
  } catch {
    throw targetReadUnavailable()
  }
}
