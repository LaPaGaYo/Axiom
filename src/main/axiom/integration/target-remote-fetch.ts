import { GitObjectIdSchema } from '../../../shared/axiom-contract/submission-params'
import { GIT_FETCH_SKIP_AUTO_MAINTENANCE_CONFIG_ARGS } from '../../../shared/git-fetch-auto-maintenance'
import { retryOnGitLockContention } from '../../../shared/git-lock-contention'
import { isMissingRemoteRefGitError } from '../../git/fetch-error-classification'
import { GitCommandTimeoutError, gitExecFileAsync } from '../../git/runner'
import { withHooklessGit } from '../execution/hookless-git'
import { fetchFailureDetail } from './fetch-failure'
import { readIntegrationGit } from './integration-merge'
import { targetReadUnavailable, type TargetRemote } from './target-remote'

export type FetchFailure =
  | NonNullable<ReturnType<typeof fetchFailureDetail>>
  | 'timeout'
  | 'unknown'
type FetchResult =
  | { status: 'fetched'; head: string }
  | { status: 'missing' }
  | { status: 'failed'; failure: FetchFailure }

export async function fetchTargetRemote(cwd: string, target: TargetRemote): Promise<FetchResult> {
  try {
    await withHooklessGit(cwd, { timeout: 60_000, confine: false }, ({ hooks, options }) =>
      retryOnGitLockContention(() =>
        gitExecFileAsync(
          [
            ...hooks,
            ...GIT_FETCH_SKIP_AUTO_MAINTENANCE_CONFIG_ARGS,
            'fetch',
            '--no-tags',
            // Submodules are not part of the target; their fetch failing would fail this one.
            '--no-recurse-submodules',
            '--',
            target.remote,
            `+refs/heads/${target.branch}:${target.ref}`
          ],
          options
        )
      )
    )
  } catch (error) {
    // Never forward the rejected fetch: its message, stderr and stdout may carry credentials.
    if (error instanceof GitCommandTimeoutError) {
      return { status: 'failed', failure: 'timeout' }
    }
    if (isMissingRemoteRefGitError(error)) {
      return { status: 'missing' }
    }
    const stderr =
      typeof error === 'object' &&
      error !== null &&
      'stderr' in error &&
      typeof error.stderr === 'string'
        ? error.stderr
        : ''
    return { status: 'failed', failure: fetchFailureDetail(stderr) ?? 'unknown' }
  }
  try {
    const head = GitObjectIdSchema.parse(
      (
        await readIntegrationGit(cwd, ['rev-parse', '--verify', `${target.ref}^{commit}`], true)
      ).trim()
    )
    return { status: 'fetched', head }
  } catch {
    throw targetReadUnavailable()
  }
}
