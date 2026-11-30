import { expect, vi } from 'vitest'
import { OrchestrationDb } from '../../runtime/orchestration/db/orchestration-db'
import { rpcFixture } from '../rpc-fixture.test-support'
import { finalizationFixture, recordHead } from '../finalization/finalization-fixture.test-support'
import { executeFinalization } from '../finalization/mission-finalize'
import { missionFinalization } from '../read-models/finalization-reads'
import { remoteRepository } from '../integration/remote-repository.test-support'
import * as counterpart from '../integration/target-remote'
import { latestDeliveryApproval } from '../approval/delivery-approval'
import { decided } from '../approval/delivery-decision-rpc.test-support'
import { MissionPendingResponseSchema } from '../../../shared/axiom-contract/mission-pending'

export async function remoteDeliveryFixture(
  options: { local?: boolean; upToDate?: boolean; grant?: boolean } = {}
) {
  const r = await remoteRepository()
  const rpc = rpcFixture()
  try {
    expect(rpc.db).toBeInstanceOf(OrchestrationDb)
    vi.mocked(counterpart.resolveTargetRemote).mockRestore()
    vi.mocked(rpc.runtime.showRepo).mockResolvedValue({
      id: 'repo',
      path: r.repo,
      displayName: 'fixture',
      badgeColor: '',
      addedAt: 0
    })
    const f = finalizationFixture(rpc.db)
    const branch = `axiom/integration/${f.missionId}`
    const ref = `refs/heads/${branch}`
    await r.git('checkout', '--detach')
    await r.git('commit', '--allow-empty', '-m', 'Integration result')
    const head = await r.git('rev-parse', 'HEAD')
    await r.git('branch', branch, head)
    if (options.local) {
      await r.git('branch', '--unset-upstream', 'main')
      await r.git('remote', 'rename', 'origin', 'archive')
    }
    if (options.upToDate) {
      await r.git('push', 'origin', `${head}:refs/heads/main`)
    }
    recordHead(f.store, f.missionId, head)
    f.missions.startFinalization(f.missionId)
    await executeFinalization({ ...f, runtime: rpc.runtime }, f.missionId)
    expect(f.store.getMission(f.missionId)?.status).toBe('READY_FOR_APPROVAL')
    const approval = latestDeliveryApproval(f.store, f.missionId)
    if (!approval) {
      throw new Error('Missing delivery approval')
    }
    if (options.grant !== false) {
      decided(await rpc.call('axiom.approval.grant', { approvalId: approval.id }))
    }
    const input = { missionId: f.missionId, approvalId: approval.id }
    const record = missionFinalization(f.store, f.missionId)
    expect(record?.outcome).toBe('ready')
    if (record?.outcome !== 'ready') {
      throw new Error('Missing ready record')
    }
    return {
      ...f,
      rpc,
      r,
      branch,
      ref,
      head,
      approval,
      input,
      record,
      deliver: () => rpc.call('axiom.mission.deliver', input),
      events: (event?: string) =>
        f.store
          .listAuditEvents({ missionId: f.missionId })
          .filter((row) => !event || row.event === event),
      pending: async () => {
        const response = await rpc.call('axiom.mission.pending', { missionId: f.missionId })
        expect(response.ok).toBe(true)
        if (!response.ok) {
          throw new Error(response.error.code)
        }
        return MissionPendingResponseSchema.parse(response.result).items
      },
      cleanup: async () => {
        rpc.db.close()
        await r.cleanup()
      }
    }
  } catch (error) {
    rpc.db.close()
    await r.cleanup()
    throw error
  }
}
