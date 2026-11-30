import { test, expect } from './helpers/orca-app'
import { withFixtureMission } from './helpers/axiom-fixture-mission'
import { inspectFixtureMission } from './helpers/axiom-fixture-inspection'
import { desktopCall } from './helpers/axiom-desktop-call'
import { PolicyResponseSchema } from '../../src/shared/axiom-contract/policy-params'

const source = process.env.AXIOM_FIXTURE_REPO
test['skip'](!source || process.platform === 'win32', 'Requires POSIX host and AXIOM_FIXTURE_REPO')

test('M3-09-4c-2d: a person chooses a model and an effort and a changed provider sets the model back', async (// oxlint-disable-next-line no-empty-pattern -- Fixture owns the background app lifecycle.
{}, testInfo) => {
  test.setTimeout(300_000)
  if (!source) {
    throw new Error('Missing AXIOM_FIXTURE_REPO')
  }
  await withFixtureMission(
    testInfo,
    source,
    async ({ page, userData, mission }) => {
      const inspect = () => inspectFixtureMission(userData, mission.id)
      const show = async () =>
        PolicyResponseSchema.parse(
          await desktopCall(page, 'axiom.policy.show', { missionId: mission.id })
        ).policy
      const policyUpdates = () =>
        inspect().audits.filter((audit) => audit.event === 'policy.updated')
      await expect.poll(() => inspect().bindings.length, { timeout: 60_000 }).toBe(1)
      const before = await show()
      expect(before.routing.roles).toEqual({})
      const updatesBefore = policyUpdates().length
      await page.getByRole('button', { name: 'Missions', exact: true }).click()
      await page
        .getByRole('navigation', { name: 'Mission list', exact: true })
        .getByRole('button')
        .filter({ hasText: mission.id })
        .click()
      const region = page.getByRole('region', { name: 'Providers', exact: true })
      await region.getByRole('button', { name: 'Edit providers', exact: true }).click()
      const form = region.getByRole('form', {
        name: 'Edit the providers of this Mission',
        exact: true
      })
      const model = form.getByRole('combobox', { name: 'Worker model', exact: true })
      await expect(model).toBeVisible()
      await expect(
        form.getByRole('table', { name: 'Provider availability', exact: true })
      ).toBeVisible({ timeout: 30_000 })
      await form.getByRole('combobox', { name: 'Workers', exact: true }).click()
      await page.getByRole('option', { name: 'Codex', exact: true }).click()
      await model.click()
      await page.getByRole('option', { name: 'GPT-5.5', exact: true }).click()
      await form.getByRole('combobox', { name: 'Worker effort', exact: true }).click()
      await page.getByRole('option', { name: 'High', exact: true }).click()
      await form.getByRole('button', { name: 'Save providers', exact: true }).click()
      const dialog = page.getByRole('dialog', { name: 'Save policy', exact: true })
      await expect(dialog).toContainText('This changes: Workers, Worker model, Worker effort.')
      await dialog.getByRole('button', { name: 'Save policy', exact: true }).click()
      await expect(region.locator('[data-providers-value="worker"]')).toHaveText(
        'Codex · model gpt-5.5 · effort high'
      )
      expect((await show()).routing).toEqual({
        ...before.routing,
        roles: { worker: { provider: 'codex', model: 'gpt-5.5', effort: 'high' } }
      })
      expect(policyUpdates()).toHaveLength(updatesBefore + 1)

      await region.getByRole('button', { name: 'Edit providers', exact: true }).click()
      await expect(
        form.getByRole('table', { name: 'Provider availability', exact: true })
      ).toBeVisible({ timeout: 30_000 })
      await form.getByRole('combobox', { name: 'Workers', exact: true }).click()
      await page.getByRole('option', { name: 'Claude', exact: true }).click()
      await expect(model).toHaveText('Provider default')
      await form.getByRole('combobox', { name: 'Workers', exact: true }).click()
      await page.getByRole('option', { name: 'Codex', exact: true }).click()
      await expect(model).toHaveText('GPT-5.5')
      await expect(form.getByRole('button', { name: 'Save providers', exact: true })).toBeDisabled()
      await form.getByRole('combobox', { name: 'Workers', exact: true }).click()
      await page.getByRole('option', { name: 'Claude', exact: true }).click()
      await form.getByRole('button', { name: 'Save providers', exact: true }).click()
      await expect(dialog).toContainText('This changes: Workers, Worker model.')
      await dialog.getByRole('button', { name: 'Save policy', exact: true }).click()
      await expect(region.locator('[data-providers-value="worker"]')).toHaveText(
        'Claude · effort high'
      )
      expect((await show()).routing).toEqual({
        ...before.routing,
        roles: { worker: { provider: 'claude', effort: 'high' } }
      })
      expect(policyUpdates()).toHaveLength(updatesBefore + 2)
    },
    { provider: 'codex', taskIds: ['T01', 'T02'], concurrencyLimit: 1, holdWorkers: true }
  )
})
