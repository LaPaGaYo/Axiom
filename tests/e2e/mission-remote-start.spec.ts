import path from 'node:path'
import { test, expect } from './helpers/orca-app'
import { git, withFixtureMission } from './helpers/axiom-fixture-mission'
import { inspectFixtureMission } from './helpers/axiom-fixture-inspection'
import { desktopCall } from './helpers/axiom-desktop-call'
import { MissionResponseSchema } from '../../src/shared/axiom-contract/mission-params'

const source = process.env.AXIOM_FIXTURE_REPO
test['skip'](!source || process.platform === 'win32', 'Requires POSIX host and AXIOM_FIXTURE_REPO')

test('REMOTE-1b: a person starts a Mission without its local-only commits', async (// oxlint-disable-next-line no-empty-pattern -- Fixture owns the hidden background app lifecycle.
{}, testInfo) => {
  test.setTimeout(300_000)
  if (!source) {
    throw new Error('Missing AXIOM_FIXTURE_REPO')
  }
  await withFixtureMission(
    testInfo,
    source,
    async ({ page, mission, clone, userData, remote, temp }) => {
      if (!remote) {
        throw new Error('Missing private remote')
      }
      git([
        '-C',
        clone,
        '-c',
        'user.name=Local Fixture',
        '-c',
        'user.email=local@example.invalid',
        '-c',
        'commit.gpgSign=false',
        'commit',
        '--allow-empty',
        '-m',
        'Local target commit'
      ])
      const localHead = git(['-C', clone, 'rev-parse', 'refs/heads/main'])
      const url = git(['-C', clone, 'remote', 'get-url', 'origin'])
      git(['-C', clone, 'remote', 'set-url', 'origin', path.join(temp, 'missing-remote.git')])
      const baseEvents = () =>
        inspectFixtureMission(userData, mission.id).audits.filter((event) =>
          ['integration.base_created', 'integration.base_reused'].includes(event.event)
        )
      const status = async () =>
        MissionResponseSchema.parse(
          await desktopCall(page, 'axiom.mission.show', { missionId: mission.id })
        ).mission.status
      await page.getByRole('button', { name: 'Missions', exact: true }).click()
      await page
        .getByRole('navigation', { name: 'Mission list', exact: true })
        .getByRole('button')
        .filter({ hasText: mission.id })
        .click()
      const start = page.getByRole('button', { name: 'Start Mission', exact: true })
      const inlineError = page.locator('p[role="alert"]')
      await start.click()
      await expect(inlineError).toHaveText(
        'target_remote_unavailable: The remote target could not be fetched; check remote access and retry. (repository)'
      )
      expect(await status()).toBe('PLANNED')
      expect(baseEvents()).toHaveLength(0)
      await testInfo.attach('remote-start-failure', {
        body: await page.screenshot(),
        contentType: 'image/png'
      })

      git(['-C', clone, 'remote', 'set-url', 'origin', url])
      await start.click()
      const dialog = page.getByRole('dialog', { name: 'Start without local commits', exact: true })
      await expect(dialog).toBeVisible()
      await expect(dialog).toContainText(
        'The local target branch has 1 commit(s) that origin/main does not have. This Mission starts from the remote branch: those commits are not part of it, and the local branch is not changed.'
      )
      await expect(dialog).toContainText(
        'origin/main also has 1 commit(s) that the local branch does not have.'
      )
      await expect(inlineError).toHaveCount(0)
      await testInfo.attach('remote-start-confirmation', {
        body: await page.screenshot(),
        contentType: 'image/png'
      })
      await dialog.getByRole('button', { name: 'Do not start', exact: true }).click()
      await expect(dialog).toHaveCount(0)
      expect(await status()).toBe('PLANNED')
      expect(baseEvents()).toHaveLength(0)

      await start.click()
      await expect(dialog).toBeVisible()
      await dialog.getByRole('button', { name: 'Start without local commits', exact: true }).click()
      await expect(dialog).toHaveCount(0)
      await expect.poll(status).toBe('EXECUTING')
      const events = baseEvents()
      expect(events).toHaveLength(1)
      expect(JSON.parse(events[0]?.after ?? '{}')).toEqual({
        sha: remote.head,
        target: {
          ref: 'refs/remotes/origin/main',
          remote: 'origin',
          branch: 'main',
          head: remote.head,
          ahead: 1,
          behind: 1,
          acknowledgedLocalAhead: true
        }
      })
      expect(git(['-C', clone, 'rev-parse', `refs/heads/axiom/integration/${mission.id}`])).toBe(
        remote.head
      )
      expect(git(['-C', clone, 'rev-parse', 'refs/heads/main'])).toBe(localHead)
      const integration = page.getByRole('region', { name: 'Integration', exact: true })
      await expect(integration.getByTestId('integration-remote-target')).toHaveText('origin/main')
      await expect(integration.getByTestId('integration-remote-head')).toHaveText(
        remote.head.slice(0, 7)
      )
      await expect(integration.getByTestId('integration-remote-head')).toHaveAttribute(
        'title',
        remote.head
      )
      await expect(integration.getByTestId('integration-remote-local')).toHaveText(
        '1 local commit(s) are not part of this Mission 1 commit(s) behind the remote branch; the Planner reads the local branch'
      )
      await testInfo.attach('remote-start-integration', {
        body: await page.screenshot(),
        contentType: 'image/png'
      })
      await desktopCall(page, 'axiom.mission.cancel', {
        missionId: mission.id,
        reason: 'Remote start scenario complete'
      })
    },
    { remote: 'private', manualStart: true, holdWorkers: true, taskIds: ['T01'] }
  )
})
