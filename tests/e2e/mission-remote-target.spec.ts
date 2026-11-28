import { writeFileSync } from 'node:fs'
import { z } from 'zod'
import { test, expect } from './helpers/orca-app'
import { FIXTURE_COMMIT, git, withFixtureMission } from './helpers/axiom-fixture-mission'
import { inspectFixtureMission } from './helpers/axiom-fixture-inspection'
import { desktopCall } from './helpers/axiom-desktop-call'
import { MissionResponseSchema } from '../../src/shared/axiom-contract/mission-params'
import type { AcceptanceCriterion } from '../../src/shared/axiom-contract/mission-objects'

const passing: AcceptanceCriterion = {
  text: 'The date-range examples include entityId',
  check: {
    kind: 'command',
    command: `node -e "process.exit(require('node:fs').readFileSync('src/services/date-range.test.ts','utf8').includes('entityId') ? 0 : 1)"`
  }
}

test('REMOTE-1a: the remote tip anchors the Mission and remote movement stops finalization', async (// oxlint-disable-next-line no-empty-pattern -- Fixture owns the hidden background app lifecycle.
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
    async ({ page, mission, clone, userData, ledgerPath, releaseWorkers, remote }) => {
      const integrationRef = `refs/heads/axiom/integration/${mission.id}`
      expect(git(['-C', clone, 'rev-parse', integrationRef])).toBe(remote?.head)
      if (!remote) {
        throw new Error('Missing private remote')
      }
      expect(git(['-C', clone, 'rev-parse', 'refs/heads/main'])).toBe(FIXTURE_COMMIT)
      const inspect = () => inspectFixtureMission(userData, mission.id)
      const show = async () =>
        MissionResponseSchema.parse(
          await desktopCall(page, 'axiom.mission.show', { missionId: mission.id })
        )
      const base = inspect().audits.find((event) => event.event === 'integration.base_created')
      expect(JSON.parse(base?.after ?? '{}')).toEqual({
        sha: remote.head,
        target: {
          ref: 'refs/remotes/origin/main',
          remote: 'origin',
          branch: 'main',
          head: remote.head,
          ahead: 0,
          behind: 1
        }
      })
      await expect.poll(() => inspect().tasks.length, { timeout: 60_000 }).toBe(2)
      const dependentId = z
        .string()
        .parse(
          inspect().tasks.find(
            (row) => z.object({ id: z.string() }).parse(JSON.parse(row.spec)).id === 'T04'
          )?.task_id
        )
      writeFileSync(`${ledgerPath}.scenario-${dependentId}`, 'deterministic-failure')
      const targetHead = remote.push()
      expect(git(['-C', clone, 'rev-parse', 'refs/remotes/origin/main'])).toBe(remote.head)
      releaseWorkers()
      await expect
        .poll(() => inspect().tasks.map((task) => task.stage), { timeout: 300_000 })
        .toEqual(['INTEGRATED', 'INTEGRATED'])
      const integrationHead = git(['-C', clone, 'rev-parse', integrationRef])
      await expect
        .poll(
          async () => {
            const shown = await show()
            return { status: shown.mission.status, finalization: shown.finalization }
          },
          { timeout: 30_000 }
        )
        .toMatchObject({
          status: 'FINALIZING',
          finalization: {
            outcome: 'stopped',
            reason: 'target_branch_moved',
            targetRef: 'refs/remotes/origin/main',
            targetHead,
            integrationHead
          }
        })
      await expect
        .poll(
          () =>
            inspect()
              .effects.filter((effect) => effect.kind === 'mission.finalize')
              .map((effect) => effect.status),
          { timeout: 30_000 }
        )
        .toEqual(['done'])
      expect(git(['-C', clone, 'rev-parse', 'refs/heads/main'])).toBe(FIXTURE_COMMIT)
      expect(git(['-C', clone, 'rev-parse', 'refs/remotes/origin/main'])).toBe(targetHead)
      const stopped = await show()
      expect(stopped.approval).toBeUndefined()
      expect(stopped.finalization).not.toHaveProperty('reportArtifactId')
      await desktopCall(page, 'axiom.mission.cancel', {
        missionId: mission.id,
        reason: 'Remote alignment is deferred'
      })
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
