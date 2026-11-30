// @vitest-environment happy-dom
import type { ReactNode } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mission, policy } from '../../../../shared/axiom-contract/contract-fixtures.test-support'
import { PolicySchema, type Policy } from '../../../../shared/axiom-contract/mission-objects'
import type { PolicyActions } from './policy-actions'
import { MissionProvidersForm } from './MissionProvidersForm'

vi.mock('@/components/ui/select', () => ({
  Select: ({
    value,
    onValueChange,
    disabled,
    children
  }: {
    value: string
    onValueChange: (value: string) => void
    disabled: boolean
    children: ReactNode
  }) => (
    <select
      value={value}
      disabled={disabled}
      onChange={(event) => onValueChange(event.currentTarget.value)}
    >
      {children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: ReactNode }) => (
    <option value={value}>{children}</option>
  )
}))

const stored = PolicySchema.parse({
  ...policy,
  routing: { roles: { worker: { provider: 'codex', model: 'gpt-5.5', effort: 'high' } } }
})
const yes = { eligible: true }
const providers = (['codex', 'claude', 'opencode'] as const).map((provider) => ({
  provider,
  planner: yes,
  worker: { low: yes, medium: yes, high: yes }
}))
const onSave = vi.fn<PolicyActions['updatePolicy']>()
const onClose = vi.fn()
const applies =
  'A Planner started after this change and Worker Attempts admitted after it use the new choice. Attempts that are already running keep their provider.'
const effortHint =
  'Without a model, the effort applies only to Codex and Claude Workers on macOS and Linux and to a Claude Planner. Every other launch then uses the default of its provider.'

function mount(current: Policy = stored, busy = false) {
  cleanup()
  render(
    <MissionProvidersForm
      missionId={mission.id}
      policy={current}
      busy={busy}
      providers={providers}
      onSave={onSave}
      onClose={onClose}
    />
  )
}
function selects() {
  return screen.getAllByRole<HTMLSelectElement>('combobox')
}
function change(index: number, value: string) {
  fireEvent.change(selects()[index], { target: { value } })
}
function reset(index: number) {
  change(index, selects()[index].options[0].value)
}
function options(index: number) {
  return Array.from(selects()[index].options, (option) => option.text)
}
async function save() {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Save providers' }))
  })
}
beforeEach(() => {
  vi.clearAllMocks()
  onSave.mockResolvedValue(false)
  mount()
})
afterEach(cleanup)

it('shows a model select and an effort select under each role', () => {
  expect(selects()).toHaveLength(6)
  expect(
    Array.from(document.querySelectorAll('label'))
      .slice(0, 6)
      .map((label) => label.textContent)
  ).toEqual([
    'Planner',
    'Planner model',
    'Planner effort',
    'Workers',
    'Worker model',
    'Worker effort'
  ])
  expect(selects().map((select) => select.selectedOptions[0].text)).toEqual([
    'Automatic',
    'Provider default',
    'Default',
    'Codex',
    'GPT-5.5',
    'High'
  ])
  expect(options(5)).toEqual(['Default', 'Low', 'Medium', 'High', 'Extra high'])
  mount(stored, true)
  expect(selects().every((select) => select.disabled)).toBe(true)
})

it('keeps the model select disabled until the role has a provider', () => {
  expect(selects()).toHaveLength(6)
  expect(selects()[1].disabled).toBe(true)
  expect(options(1)).toEqual(['Provider default'])
  expect(screen.getByText('Choose a provider to choose its model.')).toBeTruthy()
  change(0, 'claude')
  expect(selects()[1].disabled).toBe(false)
  expect(options(1)).toEqual(['Provider default', 'Fable', 'Opus', 'Sonnet', 'Haiku'])
  expect(screen.queryByText('Choose a provider to choose its model.')).toBeNull()
})

it('sets the model back to the provider default when the role provider changes', async () => {
  expect(selects()).toHaveLength(6)
  change(3, 'claude')
  expect(selects()[4].selectedOptions[0].text).toBe('Provider default')
  expect(selects()[5].value).toBe('high')
  change(3, 'codex')
  expect(selects()[4].value).toBe('gpt-5.5')
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save providers' }).disabled).toBe(
    true
  )
  change(3, 'automatic')
  await save()
  expect(onSave.mock.calls[0]?.[0].patch.routing?.roles.worker).toEqual({ effort: 'high' })
  expect(onSave.mock.calls[0]?.[1]).toBe(`This changes: Workers, Worker model. ${applies}`)
})

it('sets the effort back when the chosen model does not offer it', () => {
  expect(selects()).toHaveLength(6)
  change(3, 'claude')
  change(4, 'haiku')
  expect(selects()[5].selectedOptions[0].text).toBe('Default')
  expect(selects()[5].disabled).toBe(true)
  expect(options(5)).toEqual(['Default'])
  expect(screen.getByText('This model has no effort setting.')).toBeTruthy()
  change(4, 'sonnet')
  expect(selects()[5].disabled).toBe(false)
  expect(screen.queryByText('This model has no effort setting.')).toBeNull()
})

it('names a changed model and effort in what it hands to the confirmation', async () => {
  expect(selects()).toHaveLength(6)
  change(4, 'gpt-5.2-codex')
  change(5, 'low')
  await save()
  expect(onSave).toHaveBeenCalledExactlyOnceWith(
    {
      missionId: mission.id,
      patch: {
        routing: {
          ...stored.routing,
          roles: { worker: { provider: 'codex', model: 'gpt-5.2-codex', effort: 'low' } }
        }
      }
    },
    `This changes: Worker model, Worker effort. ${applies}`
  )
})

it('hints that an effort without a model does not reach every launch', () => {
  expect(selects()).toHaveLength(6)
  expect(screen.queryByText(effortHint)).toBeNull()
  reset(4)
  expect(selects()[5].value).toBe('high')
  expect(screen.getByText(effortHint)).toBeTruthy()
  reset(5)
  expect(screen.queryByText(effortHint)).toBeNull()
  change(2, 'xhigh')
  expect(selects()[1].disabled).toBe(true)
  expect(screen.getByText(effortHint)).toBeTruthy()
})

it('shows a stored model that is not in the list and keeps it', async () => {
  expect(selects()).toHaveLength(6)
  const current = PolicySchema.parse({
    ...stored,
    routing: { roles: { worker: { provider: 'claude', model: 'default', effort: 'xhigh' } } }
  })
  mount(current)
  expect(selects()[4].value).toBe('default')
  expect(selects()[4].selectedOptions[0].text).toBe('default (not in the list)')
  expect(selects()[4].options[0].value).not.toBe('default')
  change(0, 'codex')
  await save()
  expect(onSave.mock.calls[0]?.[0].patch.routing?.roles.worker).toEqual(
    current.routing.roles.worker
  )
})

it('shows a stored effort the model does not offer and keeps it', async () => {
  expect(selects()).toHaveLength(6)
  const current = PolicySchema.parse({
    ...stored,
    routing: { roles: { worker: { provider: 'claude', model: 'haiku', effort: 'high' } } }
  })
  mount(current)
  expect(selects()[5].disabled).toBe(false)
  expect(options(5)).toEqual(['Default', 'High (not offered by this model)'])
  expect(screen.getByText('This model has no effort setting.')).toBeTruthy()
  change(0, 'codex')
  await save()
  expect(onSave.mock.calls[0]?.[0].patch.routing?.roles.worker).toEqual(
    current.routing.roles.worker
  )
  reset(5)
  expect(selects()[5].disabled).toBe(true)
  await save()
  expect(onSave.mock.calls[1]?.[0].patch.routing?.roles.worker).toEqual({
    provider: 'claude',
    model: 'haiku'
  })
})

it('lets a person set back a stored model of a role without a provider', async () => {
  expect(selects()).toHaveLength(6)
  mount(
    PolicySchema.parse({ ...stored, routing: { roles: { worker: { model: 'stored-model' } } } })
  )
  expect(selects()[4].disabled).toBe(false)
  expect(options(4)).toEqual(['Provider default', 'stored-model'])
  expect(screen.getAllByText('Choose a provider to choose its model.')).toHaveLength(2)
  reset(4)
  expect(selects()[4].disabled).toBe(true)
  await save()
  expect(onSave.mock.calls[0]?.[0].patch.routing?.roles).toEqual({})
})

it('keeps the model of the draft when the model select reports an empty value', async () => {
  expect(selects()).toHaveLength(6)
  change(4, '')
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save providers' }).disabled).toBe(
    true
  )
  expect(selects()[4].value).toBe('gpt-5.5')
  expect(selects()[5].value).toBe('high')
  await save()
  expect(onSave).not.toHaveBeenCalled()
})

it('keeps the effort of the draft when the effort select reports an empty value', async () => {
  expect(selects()).toHaveLength(6)
  change(5, '')
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save providers' }).disabled).toBe(
    true
  )
  expect(selects()[4].value).toBe('gpt-5.5')
  expect(selects()[5].value).toBe('high')
  await save()
  expect(onSave).not.toHaveBeenCalled()
})
