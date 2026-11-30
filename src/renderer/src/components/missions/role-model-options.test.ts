import { expect, it } from 'vitest'
import {
  chooseRoleModel,
  chooseRoleProvider,
  listRoleEfforts,
  listRoleModels,
  readRoleEffort,
  type RoleModelDraft
} from './role-model-options'

const allEfforts = ['low', 'medium', 'high', 'xhigh']
const opened: RoleModelDraft = { provider: 'codex', model: 'gpt-5.5', effort: 'high' }

it('lists the models of a provider in the order of the kernel list', () => {
  expect(listRoleModels('claude')).toEqual([
    { id: 'fable', label: 'Fable' },
    { id: 'opus', label: 'Opus' },
    { id: 'sonnet', label: 'Sonnet' },
    { id: 'haiku', label: 'Haiku' }
  ])
  expect(listRoleModels('codex')).toEqual([
    { id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol' },
    { id: 'gpt-5.6-terra', label: 'GPT-5.6 Terra' },
    { id: 'gpt-5.6-luna', label: 'GPT-5.6 Luna' },
    { id: 'gpt-5.5', label: 'GPT-5.5' },
    { id: 'gpt-5.2-codex', label: 'GPT-5.2 Codex' }
  ])
})

it('lists no model without a provider', () => {
  for (const provider of [null, 'unknown-provider', 'opencode']) {
    expect(listRoleModels(provider)).toEqual([])
  }
})

it('offers all four efforts with the default model', () => {
  for (const provider of [null, 'claude', 'codex', 'opencode', 'unknown-provider']) {
    expect(listRoleEfforts(provider, null)).toEqual(allEfforts)
  }
  expect(listRoleEfforts(null, 'stored-model')).toEqual(allEfforts)
  expect(allEfforts.map(readRoleEffort)).toEqual(allEfforts)
  for (const value of ['default', 'max', 'ultra', '', 'invalid']) {
    expect(readRoleEffort(value)).toBeNull()
  }
})

it('offers the efforts the launch check accepts and none it refuses', () => {
  for (const provider of ['claude', 'codex']) {
    for (const { id } of listRoleModels(provider)) {
      expect(listRoleEfforts(provider, id)).toEqual(id === 'haiku' ? [] : allEfforts)
    }
    expect(listRoleEfforts(provider, 'unknown-model')).toEqual(allEfforts)
  }
  expect(listRoleEfforts('opencode', 'stored-model')).toEqual([])
  expect(listRoleEfforts('unknown-provider', 'stored-model')).toEqual([])
})

it('changing the provider of a role sets its model back and keeps its effort', () => {
  for (const provider of ['claude', null]) {
    expect(chooseRoleProvider(opened, opened, provider)).toEqual({
      provider,
      model: null,
      effort: 'high'
    })
  }
  expect(opened).toEqual({ provider: 'codex', model: 'gpt-5.5', effort: 'high' })
})

it('changing the model of a role sets back an effort the model does not offer', () => {
  const claude: RoleModelDraft = { provider: 'claude', model: 'sonnet', effort: 'xhigh' }
  expect(chooseRoleModel(claude, 'haiku')).toEqual({
    provider: 'claude',
    model: 'haiku',
    effort: null
  })
  for (const model of ['opus', 'unknown-model', null]) {
    expect(chooseRoleModel(claude, model)).toEqual({ ...claude, model })
  }
  expect(chooseRoleModel({ ...opened, provider: 'opencode' }, 'custom')).toEqual({
    provider: 'opencode',
    model: 'custom',
    effort: null
  })
  expect(chooseRoleModel({ ...opened, provider: null }, null)).toEqual({
    provider: null,
    model: null,
    effort: 'high'
  })
})

it('choosing the opened provider again brings the opened model back', () => {
  const changed = chooseRoleProvider(opened, opened, 'claude')
  expect(chooseRoleProvider(opened, changed, 'codex')).toEqual(opened)
  expect(chooseRoleProvider(opened, { ...changed, effort: 'low' }, 'codex')).toEqual({
    ...opened,
    effort: 'low'
  })
  const automatic: RoleModelDraft = { provider: null, model: 'stored-model', effort: null }
  expect(chooseRoleProvider(automatic, opened, null)).toEqual({ ...automatic, effort: 'high' })
})
