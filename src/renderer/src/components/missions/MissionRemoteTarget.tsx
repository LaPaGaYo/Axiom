import { useTranslation } from 'react-i18next'
import { translate } from '@/i18n/i18n'
import type { MissionRemoteTarget as RemoteTarget } from '../../../../shared/axiom-contract/integration-batch'

export function MissionRemoteTarget({ remoteTarget }: { remoteTarget: RemoteTarget }) {
  useTranslation()
  const { remote, branch, head, ahead, behind } = remoteTarget
  const local: string[] = []
  if (ahead) {
    local.push(
      translate(
        'missions.remoteTargetLocalAhead',
        '{{ahead}} local commit(s) are not part of this Mission',
        { ahead }
      )
    )
  }
  if (behind) {
    local.push(
      translate(
        'missions.remoteTargetLocalBehind',
        '{{behind}} commit(s) behind the remote branch; the Planner reads the local branch',
        { behind }
      )
    )
  }
  return (
    <>
      <div>
        <dt className="text-muted-foreground">
          {translate('missions.remoteTarget', 'Remote target')}
        </dt>
        <dd className="break-all font-mono" data-testid="integration-remote-target">
          {remote}/{branch}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">
          {translate('missions.remoteTargetHead', 'Remote commit at start')}
        </dt>
        <dd className="font-mono" title={head} data-testid="integration-remote-head">
          {head.slice(0, 7)}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">
          {translate('missions.remoteTargetLocal', 'Local branch at start')}
        </dt>
        <dd data-testid="integration-remote-local">
          {local.length
            ? local.join(' ')
            : translate(
                'missions.remoteTargetLocalSame',
                'At the same commit as the remote branch'
              )}
        </dd>
      </div>
    </>
  )
}
