import { parseGitRevListAheadBehindCounts } from '../../../shared/git-rev-list-output'
import { MissionControllerError } from '../mission-controller/controller-context'
import { readIntegrationGit } from './integration-merge'
import { resolveTargetRemote, targetReadUnavailable } from './target-remote'
import { fetchTargetRemote } from './target-remote-fetch'

export async function prepareRemoteTarget(input: {
  repoPath: string
  targetBranch: string
  missionId: string
  acknowledgeLocalAhead?: boolean
}) {
  const target = await resolveTargetRemote(input.repoPath, input.targetBranch)
  if (!target) {
    return null
  }
  const fetched = await fetchTargetRemote(input.repoPath, target)
  const identity = { missionId: input.missionId, remote: target.remote, branch: target.branch }
  if (fetched.status === 'failed') {
    throw new MissionControllerError('target_remote_unavailable', {
      ...identity,
      failure: fetched.failure,
      reason: 'The remote target could not be fetched; check remote access and retry.'
    })
  }
  if (fetched.status === 'missing') {
    if (!target.configured) {
      return null
    }
    throw new MissionControllerError('target_remote_branch_missing', {
      ...identity,
      reason:
        'The configured upstream branch no longer exists on the remote; restore it or correct the upstream and retry.'
    })
  }
  let counts
  try {
    counts = parseGitRevListAheadBehindCounts(
      await readIntegrationGit(
        input.repoPath,
        [
          'rev-list',
          '--left-right',
          '--count',
          `refs/heads/${input.targetBranch}...${fetched.head}`
        ],
        true
      )
    )
  } catch {
    throw targetReadUnavailable()
  }
  if (counts.status !== 'ok') {
    throw targetReadUnavailable()
  }
  const { ahead, behind } = counts
  if (ahead > 0 && input.acknowledgeLocalAhead !== true) {
    throw new MissionControllerError('target_local_ahead', {
      ...identity,
      ahead,
      behind,
      reason:
        'The local target branch has commits absent from the remote; acknowledge their exclusion to start.'
    })
  }
  return {
    ref: target.ref,
    remote: target.remote,
    branch: target.branch,
    head: fetched.head,
    ahead,
    behind,
    ...(ahead > 0 ? { acknowledgedLocalAhead: true as const } : {})
  }
}
