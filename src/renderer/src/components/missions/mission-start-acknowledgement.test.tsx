// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { MissionsSlice } from '@/store/slices/missions'
import type { TopLevelView } from '../../../../shared/ui-chrome-types'
import { mission } from '../../../../shared/axiom-contract/contract-fixtures.test-support'
import {
  ConfirmationDialogContext,
  type ConfirmationDialogOptions
} from '@/components/confirmation-dialog-context'

vi.mock('@/store', async () => {
  const { create } = await import('zustand')
  const { createMissionsSlice } = await import('@/store/slices/missions')
  return {
    useAppStore: create<MissionsSlice & { activeView: TopLevelView }>()((...args) => ({
      activeView: 'missions',
      ...createMissionsSlice(...args)
    }))
  }
})
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }))
vi.mock('@/lib/window-visibility-interval', () => ({ installWindowVisibilityInterval: vi.fn() }))
import { useAppStore } from '@/store'
import { toast } from 'sonner'
import {
  useMissionsPageController,
  type MissionsPageController
} from './use-missions-page-controller'

function deferred<T>() {
  let resolve: (value: T) => void = () => {
    throw new Error('Uninitialized promise')
  }
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
const success = (result: unknown) => ({
  id: 'desktop-ipc',
  ok: true,
  result,
  _meta: { runtimeId: 'fixture-runtime' }
})
const refusal = (code: string, data: unknown) => ({
  id: 'desktop-ipc',
  ok: false,
  error: { code, message: code, data }
})
const aheadData = {
  missionId: mission.id,
  remote: 'origin',
  branch: 'main',
  ahead: 2,
  behind: 0,
  reason:
    'The local target branch has commits absent from the remote; acknowledge their exclusion to start.'
}
const aheadText =
  'The local target branch has 2 commit(s) that origin/main does not have. This Mission starts from the remote branch: those commits are not part of it, and the local branch is not changed.'
const firstKey = JSON.stringify([
  'start',
  {
    missionId: mission.id,
    reason: 'User requested start from Mission Home'
  }
])
const state: {
  controller?: MissionsPageController
  first: unknown
  second: unknown
  show?: Promise<unknown>
  dialog: ReturnType<typeof deferred<boolean>>
  starts: number
  events: string[]
} = { first: undefined, second: undefined, dialog: deferred<boolean>(), starts: 0, events: [] }
const call = vi.fn(
  async (request: {
    method: string
    params: unknown
    envelope?: { orchestrationRequestId: string }
  }) => {
    const shown = { ...mission, status: 'PLANNED', activeGoalRevisionId: null }
    switch (request.method) {
      case 'axiom.mission.start':
        state.starts += 1
        return state.starts === 1 ? state.first : state.second
      case 'axiom.mission.show': {
        const result = state.show ? await state.show : success({ mission: shown })
        state.events.push('read')
        return result
      }
      case 'axiom.mission.list':
        return success({ missions: [shown] })
      case 'axiom.task.list':
        return success({ tasks: [] })
      case 'axiom.plan.list':
        return success({ planRevisions: [] })
      case 'axiom.attempt.list':
        return success({ attempts: [] })
      case 'axiom.mission.pending':
        return success({ missionId: mission.id, items: [] })
      default:
        return refusal('method_not_found', {})
    }
  }
)
const confirm = vi.fn((_options: ConfirmationDialogOptions) => {
  state.events.push('dialog')
  return state.dialog.promise
})
const container = document.createElement('div')
const root = createRoot(container)
function Harness() {
  const controller = useMissionsPageController()
  state.controller = controller
  return controller.error ? <p role="alert">{controller.error}</p> : null
}
function current() {
  if (!state.controller) {
    throw new Error('Controller not mounted')
  }
  return state.controller
}
async function mount() {
  await act(async () =>
    root.render(
      <ConfirmationDialogContext.Provider value={confirm}>
        <Harness />
      </ConfirmationDialogContext.Provider>
    )
  )
}
const startCalls = () =>
  call.mock.calls.filter(([request]) => request.method === 'axiom.mission.start')
const showCalls = () =>
  call.mock.calls.filter(([request]) => request.method === 'axiom.mission.show')
beforeEach(() => {
  state.first = refusal('target_local_ahead', aheadData)
  state.second = success({ mission: { ...mission, status: 'EXECUTING' } })
  state.show = undefined
  state.dialog = deferred<boolean>()
  state.starts = 0
  state.events = []
  call.mockClear()
  confirm.mockClear()
  vi.mocked(toast.error).mockClear()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('window', { api: { runtime: { call } } })
  useAppStore.setState({
    selectedMissionId: mission.id,
    selectedTaskId: null,
    missionRequests: {},
    missionError: null,
    missionCreateOpen: false
  })
})
afterEach(async () => {
  await act(async () => {
    state.dialog.resolve(false)
  })
  act(() => root.render(null))
  state.controller = undefined
  vi.unstubAllGlobals()
})

it('sends only the Mission id on the first start', async () => {
  const first = deferred<unknown>()
  state.first = first.promise
  await mount()
  await act(async () => current().missionAction('start'))
  expect(startCalls()).toHaveLength(1)
  expect(startCalls()[0]?.[0].params).toEqual({ missionId: mission.id })
  expect(Object.keys(useAppStore.getState().missionRequests)).toEqual([firstKey])
  expect(startCalls()[0]?.[0].envelope?.orchestrationRequestId).toBe(
    useAppStore.getState().missionRequests[firstKey]?.id
  )
  await act(async () => first.resolve(state.second))
})

it('asks before starting without local commits and reports nothing', async () => {
  await mount()
  await act(async () => current().missionAction('start'))
  expect(confirm).toHaveBeenCalledTimes(1)
  expect(confirm.mock.calls[0]?.[0]).toEqual({
    title: 'Start without local commits',
    confirmLabel: 'Start without local commits',
    description: aheadText,
    cancelLabel: 'Do not start',
    confirmVariant: 'default',
    cancelVariant: 'ghost'
  })
  expect(current().error).toBeNull()
  expect(container.querySelector('p[role="alert"]')).toBeNull()
  expect(toast.error).not.toHaveBeenCalled()
  expect(current().busy).toBe(true)
})

it('opens the dialog only after the page was read again', async () => {
  await mount()
  const pageRead = deferred<unknown>()
  state.show = pageRead.promise
  state.events = []
  await act(async () => current().missionAction('start'))
  expect(showCalls()).toHaveLength(2)
  expect(confirm).not.toHaveBeenCalled()
  await act(async () =>
    pageRead.resolve(
      success({ mission: { ...mission, status: 'PLANNED', activeGoalRevisionId: null } })
    )
  )
  expect(confirm).toHaveBeenCalledTimes(1)
  expect(state.events).toEqual(['read', 'dialog'])
})

it('adds the behind sentence when the remote branch also moved', async () => {
  state.first = refusal('target_local_ahead', { ...aheadData, behind: 3 })
  await mount()
  await act(async () => current().missionAction('start'))
  expect(confirm).toHaveBeenCalledTimes(1)
  expect(confirm.mock.calls[0]?.[0].description).toBe(
    `${aheadText} origin/main also has 3 commit(s) that the local branch does not have.`
  )
})

it('sends the acknowledgement once after the person confirms', async () => {
  await mount()
  await act(async () => current().missionAction('start'))
  expect(confirm).toHaveBeenCalledTimes(1)
  expect(startCalls()).toHaveLength(1)
  const second = deferred<unknown>()
  state.second = second.promise
  await act(async () => state.dialog.resolve(true))
  expect(startCalls()).toHaveLength(2)
  expect(startCalls()[1]?.[0].params).toEqual({
    missionId: mission.id,
    acknowledgeLocalAhead: true
  })
  expect(startCalls()[1]?.[0].envelope?.orchestrationRequestId).not.toBe(
    startCalls()[0]?.[0].envelope?.orchestrationRequestId
  )
  expect(Object.keys(useAppStore.getState().missionRequests)).toEqual([
    JSON.stringify(['start', { missionId: mission.id, acknowledgeLocalAhead: true }])
  ])
  await act(async () => second.resolve(success({ mission: { ...mission, status: 'EXECUTING' } })))
  expect(showCalls()).toHaveLength(3)
  await act(async () => current().refresh())
  expect(startCalls()).toHaveLength(2)
  expect(confirm).toHaveBeenCalledTimes(1)
  expect(current().busy).toBe(false)
})

it('declining sends nothing more and shows nothing', async () => {
  await mount()
  await act(async () => current().missionAction('start'))
  expect(confirm).toHaveBeenCalledTimes(1)
  await act(async () => state.dialog.resolve(false))
  expect(startCalls()).toHaveLength(1)
  expect(current().detail?.mission.status).toBe('PLANNED')
  expect(current().busy).toBe(false)
  expect(current().error).toBeNull()
  expect(toast.error).not.toHaveBeenCalled()
  expect(container.querySelector('p[role="alert"]')).toBeNull()
})

it('a refused acknowledged start shows like any refusal', async () => {
  state.second = refusal('target_local_ahead', aheadData)
  await mount()
  await act(async () => current().missionAction('start'))
  expect(confirm).toHaveBeenCalledTimes(1)
  await act(async () => state.dialog.resolve(true))
  const text = `target_local_ahead: ${aheadData.reason}`
  expect(current().error).toBe(text)
  expect(container.querySelector('p[role="alert"]')?.textContent).toBe(text)
  expect(toast.error).toHaveBeenCalledExactlyOnceWith(text)
  expect(confirm).toHaveBeenCalledTimes(1)
  expect(startCalls()).toHaveLength(2)
  expect(showCalls()).toHaveLength(3)
})

it('unreadable local ahead data shows the refusal text', async () => {
  await mount()
  for (const patch of [
    { remote: '' },
    { branch: '' },
    { ahead: 0 },
    { ahead: 1.5 },
    { ahead: '2' },
    { behind: -1 },
    { behind: 0.5 },
    { behind: undefined }
  ]) {
    state.starts = 0
    state.first = refusal('target_local_ahead', { ...aheadData, ...patch })
    await act(async () => current().missionAction('start'))
    expect(confirm).not.toHaveBeenCalled()
    expect(current().error).toBe(`target_local_ahead: ${aheadData.reason}`)
    expect(toast.error).toHaveBeenLastCalledWith(`target_local_ahead: ${aheadData.reason}`)
  }
})

it('another start refusal keeps the existing report', async () => {
  const reason =
    'The configured upstream branch no longer exists on the remote; restore it or correct the upstream and retry.'
  state.first = refusal('target_remote_branch_missing', { reason })
  await mount()
  await act(async () => current().missionAction('start'))
  expect(current().error).toBe(`target_remote_branch_missing: ${reason}`)
  expect(toast.error).toHaveBeenLastCalledWith(`target_remote_branch_missing: ${reason}`)
  expect(confirm).not.toHaveBeenCalled()
  state.starts = 0
  state.first = refusal('transport_error', { reason: 'No reply' })
  state.second = state.first
  await act(async () => current().missionAction('start'))
  const retained = useAppStore.getState().missionRequests[firstKey]?.id
  expect(retained).toBeTruthy()
  await act(async () => current().missionAction('start'))
  expect(startCalls().at(-1)?.[0].envelope?.orchestrationRequestId).toBe(retained)
})
