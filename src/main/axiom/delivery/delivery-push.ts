import { retryOnGitLockContention } from '../../../shared/git-lock-contention'
import { GitCommandTimeoutError, gitExecFileAsync } from '../../git/runner'
import { withHooklessGit } from '../execution/hookless-git'
import { deliveryPushAnswer } from './delivery-push-answer'

export async function pushDelivery(cwd: string, remote: string, head: string, destination: string) {
  try {
    const output = await withHooklessGit(
      cwd,
      { timeout: 120_000, confine: false },
      ({ hooks, options }) =>
        retryOnGitLockContention(() =>
          gitExecFileAsync(
            [
              ...hooks,
              '-c',
              'push.followTags=false',
              'push',
              '--porcelain',
              '--no-recurse-submodules',
              '--',
              remote,
              `${head}:${destination}`
            ],
            options
          )
        )
    )
    return deliveryPushAnswer({ ...output, timedOut: false, destination })
  } catch (error) {
    // Git output may contain credentials. Only the classifier result crosses this boundary.
    const output = typeof error === 'object' && error !== null ? error : {}
    return deliveryPushAnswer({
      stdout: 'stdout' in output ? output.stdout : undefined,
      stderr: 'stderr' in output ? output.stderr : undefined,
      timedOut: error instanceof GitCommandTimeoutError,
      destination
    })
  }
}
