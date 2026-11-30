import { randomUUID } from 'node:crypto'
import { chmodSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { test, expect } from './helpers/orca-app'
import { FIXTURE_COMMIT, git, withFixtureMission } from './helpers/axiom-fixture-mission'
import { inspectFixtureMission } from './helpers/axiom-fixture-inspection'
import { desktopCall } from './helpers/axiom-desktop-call'
import { MissionResponseSchema } from '../../src/shared/axiom-contract/mission-params'
import { MissionPendingResponseSchema } from '../../src/shared/axiom-contract/mission-pending'
import { ORCHESTRATION_CONTRACT_VERSION } from '../../src/shared/protocol-version'
import { RuntimeRpcEnvelopeSchema } from '../../src/shared/runtime-rpc-envelope'
import type { AcceptanceCriterion } from '../../src/shared/axiom-contract/mission-objects'

const passing: AcceptanceCriterion = {
  text: 'The date-range examples include entityId',
  check: {
    kind: 'command',
    command: `node -e "process.exit(require('node:fs').readFileSync('src/services/date-range.test.ts','utf8').includes('entityId') ? 0 : 1)"`
  }
}

test('REMOTE-2a: an approved Mission is pushed to its remote and waits to be merged', async (// oxlint-disable-next-line no-empty-pattern -- Fixture owns the hidden background app lifecycle.
{}, testInfo) => {
  test.setTimeout(600_000)
  const source = process.env.AXIOM_FIXTURE_REPO
  if (!source || process.platform === 'win32') {
    test['skip'](true, 'Requires a POSIX fixture host')
    return
  }
  await withFixtureMission(
    testInfo,
    source,
    async ({ page, mission, clone, userData, ledgerPath, releaseWorkers, remote, temp }) => {
      const mirror = path.join(temp, 'remote.git')
      const branch = `axiom/integration/${mission.id}`
      const ref = `refs/heads/${branch}`
      const inspect = () => inspectFixtureMission(userData, mission.id)
      const show = async () =>
        MissionResponseSchema.parse(
          await desktopCall(page, 'axiom.mission.show', { missionId: mission.id })
        )
      const pending = async () =>
        MissionPendingResponseSchema.parse(
          await desktopCall(page, 'axiom.mission.pending', { missionId: mission.id })
        )
      await expect.poll(() => inspect().tasks.length, { timeout: 60_000 }).toBe(2)
      const dependentId = z
        .string()
        .parse(
          inspect().tasks.find(
            (row) => z.object({ id: z.string() }).parse(JSON.parse(row.spec)).id === 'T04'
          )?.task_id
        )
      writeFileSync(`${ledgerPath}.scenario-${dependentId}`, 'deterministic-failure')
      releaseWorkers()
      await expect
        .poll(async () => (await show()).mission.status, { timeout: 300_000 })
        .toBe('READY_FOR_APPROVAL')
      const ready = await show()
      expect(ready.finalization).toMatchObject({
        outcome: 'ready',
        targetRef: 'refs/remotes/origin/main',
        targetHead: remote?.head
      })
      const head = git(['-C', clone, 'rev-parse', ref])
      const granted = MissionResponseSchema.parse(
        await desktopCall(page, 'axiom.approval.grant', { approvalId: ready.approval?.id })
      )
      expect(granted.approval?.status).toBe('GRANTED')
      const input = { missionId: mission.id, approvalId: granted.approval?.id }
      const hook = path.join(mirror, 'hooks', 'pre-receive')
      writeFileSync(hook, '#!/bin/sh\nexit 1\n')
      chmodSync(hook, 0o755)
      // desktopCall keeps only the refusal code; inspect the same IPC envelope to check its data.
      const refused = RuntimeRpcEnvelopeSchema.parse(
        await page.evaluate((request) => window.api.runtime.call(request), {
          method: 'axiom.mission.deliver',
          params: input,
          envelope: {
            orchestrationContractVersion: ORCHESTRATION_CONTRACT_VERSION,
            orchestrationRequestId: randomUUID()
          }
        })
      )
      expect(refused).toMatchObject({
        ok: false,
        error: { code: 'delivery_stopped', data: { reason: 'push_failed', failure: 'rejected' } }
      })
      const stopped = await show()
      expect(stopped.mission.status).toBe('READY_FOR_APPROVAL')
      expect(stopped.approval?.status).toBe('GRANTED')
      expect(git(['-C', mirror, 'for-each-ref', '--format=%(refname)', ref])).toBe('')
      expect(
        (await pending()).items.find((item) => item.reason === 'delivery_stopped')?.summary
      ).toContain('rejected')
      rmSync(hook)
      const delivered = MissionResponseSchema.parse(
        await desktopCall(page, 'axiom.mission.deliver', input)
      )
      expect(delivered.mission.status).toBe('AWAITING_MERGE')
      expect(delivered.approval).toMatchObject({
        id: input.approvalId,
        status: 'CONSUMED',
        outcome: 'pushed'
      })
      expect(git(['-C', mirror, 'rev-parse', ref])).toBe(head)
      expect(git(['-C', mirror, 'rev-parse', 'refs/heads/main'])).toBe(remote?.head)
      expect(git(['-C', clone, 'rev-parse', 'refs/heads/main'])).toBe(FIXTURE_COMMIT)
      expect(git(['-C', clone, 'config', '--list'])).not.toContain(`branch.${branch}.`)
      const waiting = await pending()
      expect(waiting.items).toHaveLength(1)
      expect(waiting.items[0]?.reason).toBe('awaiting_merge')
      expect(waiting.items[0]?.summary).toContain('unsupported_host')
      expect(waiting.items[0]?.summary).toContain('Delivering again with the same approval')
      const retried = MissionResponseSchema.parse(
        await desktopCall(page, 'axiom.mission.deliver', input)
      )
      expect(retried.mission.status).toBe('AWAITING_MERGE')
      expect(retried.approval).toMatchObject({
        id: input.approvalId,
        status: 'CONSUMED',
        outcome: 'pushed'
      })
      const retriedWaiting = await pending()
      expect(retriedWaiting.items).toHaveLength(1)
      expect(retriedWaiting.items[0]?.reason).toBe('awaiting_merge')
      expect(retriedWaiting.items[0]?.summary).toContain('unsupported_host')
      await page.getByRole('button', { name: 'Missions', exact: true }).click()
      await page
        .getByRole('navigation', { name: 'Mission list', exact: true })
        .getByRole('button')
        .filter({ hasText: mission.id })
        .click()
      await expect(page.locator('[data-mission-status="AWAITING_MERGE"]').first()).toHaveText(
        'Awaiting merge',
        { timeout: 30_000 }
      )
      await desktopCall(page, 'axiom.mission.cancel', {
        missionId: mission.id,
        reason: 'Remote delivery checked'
      })
      expect((await show()).mission.status).toBe('CANCELED')
      expect(git(['-C', mirror, 'rev-parse', ref])).toBe(head)
    },
    {
      taskIds: ['T01', 'T04'],
      remote: 'private',
      acceptanceCriteria: [passing],
      holdWorkers: true,
      runVerification: true,
      runIntegration: true,
      extraAllowedPaths: ['src/services/date-range.ts', 'src/domain/recurrence.ts']
    }
  )
})
