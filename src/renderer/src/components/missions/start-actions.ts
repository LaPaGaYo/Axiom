import { z } from 'zod'
import { axiomClient, AxiomRpcError } from '@/lib/axiom-client'
import { translate } from '@/i18n/i18n'

const LocalAhead = z.object({
  remote: z.string().min(1),
  branch: z.string().min(1),
  ahead: z.number().int().positive(),
  behind: z.number().int().nonnegative()
})

export function createStartAction(
  mutate: (key: string, operation: (id: string) => Promise<unknown>) => Promise<boolean>,
  confirmAction: (
    title: string,
    description: string,
    action: () => Promise<unknown>,
    cancelLabel?: string,
    variant?: 'default' | 'destructive'
  ) => Promise<void>
) {
  return async (params: { missionId: string; reason: string }) => {
    const refusal: { localAhead?: z.infer<typeof LocalAhead> } = {}
    await mutate(JSON.stringify(['start', params]), async (id) => {
      try {
        await axiomClient.startMission({ missionId: params.missionId }, id)
      } catch (failure) {
        const parsed =
          failure instanceof AxiomRpcError && failure.code === 'target_local_ahead'
            ? LocalAhead.safeParse(failure.data)
            : undefined
        if (!parsed?.success) {
          throw failure
        }
        refusal.localAhead = parsed.data
      }
    })
    const localAhead = refusal.localAhead
    if (!localAhead) {
      return
    }
    const description = translate(
      'missions.startLocalAhead',
      'The local target branch has {{ahead}} commit(s) that {{remote}}/{{branch}} does not have. This Mission starts from the remote branch: those commits are not part of it, and the local branch is not changed.',
      localAhead
    )
    const behind = localAhead.behind
      ? ` ${translate(
          'missions.startLocalBehind',
          '{{remote}}/{{branch}} also has {{behind}} commit(s) that the local branch does not have.',
          localAhead
        )}`
      : ''
    const acknowledged = { missionId: params.missionId, acknowledgeLocalAhead: true }
    await confirmAction(
      translate('missions.startWithoutLocal', 'Start without local commits'),
      description + behind,
      () =>
        mutate(JSON.stringify(['start', acknowledged]), (id) =>
          axiomClient.startMission(acknowledged, id)
        ),
      translate('missions.startKeepPlanned', 'Do not start'),
      'default'
    )
  }
}
