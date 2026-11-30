import { expect, it } from 'vitest'
import { mission, policy } from '../../../../shared/axiom-contract/contract-fixtures.test-support'
import { PolicySchema } from '../../../../shared/axiom-contract/mission-objects'
import { buildProvidersUpdate, openProvidersDraft } from './providers-draft'

const stored = PolicySchema.parse({
  ...policy,
  routing: {
    roles: {
      planner: { provider: 'claude', model: 'sonnet', effort: 'medium' },
      worker: { provider: 'codex', model: 'gpt-5.5', effort: 'high' }
    },
    models: { codex: 'provider-model' },
    disallowedProviders: ['opencode'],
    requireCertified: true
  }
})

it('opens the draft with the stored model and effort of each role', () => {
  expect(openProvidersDraft(stored.routing)).toMatchObject({
    plannerModel: 'sonnet',
    plannerEffort: 'medium',
    workerModel: 'gpt-5.5',
    workerEffort: 'high'
  })
  const empty = PolicySchema.parse({
    ...stored,
    routing: { roles: { worker: { model: '' } } }
  })
  for (const routing of [empty.routing, null, undefined]) {
    expect(openProvidersDraft(routing)).toMatchObject({
      plannerModel: null,
      plannerEffort: null,
      workerModel: null,
      workerEffort: null
    })
  }
})

it('writes a role model and effort only when they changed', () => {
  const opened = openProvidersDraft(stored.routing)
  const current = PolicySchema.parse({
    ...stored,
    routing: {
      ...stored.routing,
      models: { codex: 'new-provider-model' },
      roles: {
        planner: { provider: 'codex', model: 'concurrent-model', effort: 'low' },
        worker: { provider: 'claude', model: 'concurrent-worker-model', effort: 'medium' }
      }
    }
  })
  const changed = buildProvidersUpdate(mission.id, current, opened, {
    ...opened,
    plannerModel: 'opus',
    workerEffort: 'xhigh'
  })
  expect(changed.changed).toEqual(['plannerModel', 'workerEffort'])
  expect(changed.params?.patch.routing).toEqual({
    ...current.routing,
    roles: {
      planner: { ...current.routing.roles.planner, model: 'opus' },
      worker: { ...current.routing.roles.worker, effort: 'xhigh' }
    }
  })
  const otherFields = buildProvidersUpdate(mission.id, current, opened, {
    ...opened,
    plannerEffort: 'high',
    workerModel: 'gpt-5.2-codex'
  })
  expect(otherFields.changed).toEqual(['plannerEffort', 'workerModel'])
  expect(otherFields.params?.patch.routing?.roles).toEqual({
    planner: { ...current.routing.roles.planner, effort: 'high' },
    worker: { ...current.routing.roles.worker, model: 'gpt-5.2-codex' }
  })
  expect(buildProvidersUpdate(mission.id, current, opened, opened).params).toBeNull()
  expect(current.routing.roles.worker?.model).toBe('concurrent-worker-model')
  expect(stored.routing.roles.planner?.model).toBe('sonnet')
})

it('deletes the key of a model or effort set back to the default', () => {
  const opened = openProvidersDraft(stored.routing)
  const update = buildProvidersUpdate(mission.id, stored, opened, {
    ...opened,
    plannerModel: null,
    plannerEffort: null,
    workerModel: null,
    workerEffort: null
  })
  expect(update.changed).toEqual(['plannerModel', 'plannerEffort', 'workerModel', 'workerEffort'])
  expect(update.params?.patch.routing).toEqual({
    ...stored.routing,
    roles: { planner: { provider: 'claude' }, worker: { provider: 'codex' } }
  })
})

it('removes a role left without any key after its model was cleared', () => {
  const current = PolicySchema.parse({
    ...stored,
    routing: { ...stored.routing, roles: { worker: { model: 'stored-model' } } }
  })
  const opened = openProvidersDraft(current.routing)
  const update = buildProvidersUpdate(mission.id, current, opened, {
    ...opened,
    workerModel: null
  })
  expect(update.params?.patch.routing?.roles).toEqual({})
  expect(current.routing.roles.worker).toEqual({ model: 'stored-model' })
})
