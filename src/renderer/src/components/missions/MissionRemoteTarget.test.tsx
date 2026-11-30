// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { MissionIntegration } from './MissionIntegration'

const remoteTarget = {
  remote: 'origin',
  branch: 'release',
  head: '1'.repeat(40),
  ahead: 1,
  behind: 2
}
const integration = {
  branch: 'axiom/integration/mission-1',
  recordedHead: '2'.repeat(40),
  remoteTarget
}
afterEach(cleanup)

it('shows the remote branch and the commit the Mission started from', () => {
  const { container } = render(
    <MissionIntegration integration={integration} tasks={[]} onSelect={vi.fn()} />
  )
  expect(screen.queryByTestId('integration-remote-target')?.textContent).toBe('origin/release')
  expect(screen.queryByTestId('integration-remote-head')?.textContent).toBe('1111111')
  expect(screen.queryByTestId('integration-remote-head')?.getAttribute('title')).toBe(
    remoteTarget.head
  )
  expect(screen.queryByTestId('integration-recorded-head')?.textContent).toBe('2222222')
  expect(Array.from(container.querySelectorAll('dl dt'), (node) => node.textContent)).toEqual([
    'Integration branch',
    'Recorded head',
    'Remote target',
    'Remote commit at start',
    'Local branch at start'
  ])
  expect(screen.queryByTestId('integration-remote-target')?.className).toBe('break-all font-mono')
})

it('words the local branch at start by its ahead and behind counts', () => {
  const { rerender } = render(<MissionIntegration tasks={[]} onSelect={vi.fn()} />)
  for (const [ahead, behind, text] of [
    [0, 0, 'At the same commit as the remote branch'],
    [2, 0, '2 local commit(s) are not part of this Mission'],
    [0, 3, '3 commit(s) behind the remote branch; the Planner reads the local branch'],
    [
      2,
      3,
      '2 local commit(s) are not part of this Mission 3 commit(s) behind the remote branch; the Planner reads the local branch'
    ]
  ] as const) {
    rerender(
      <MissionIntegration
        integration={{ ...integration, remoteTarget: { ...remoteTarget, ahead, behind } }}
        tasks={[]}
        onSelect={vi.fn()}
      />
    )
    expect(screen.queryByTestId('integration-remote-local')?.textContent).toBe(text)
  }
})

it('a Mission started from its local branch shows no remote facts', () => {
  render(
    <MissionIntegration
      integration={{ branch: integration.branch, recordedHead: integration.recordedHead }}
      tasks={[]}
      onSelect={vi.fn()}
    />
  )
  expect(screen.queryByTestId('integration-recorded-head')?.textContent).toBe('2222222')
  for (const id of [
    'integration-remote-target',
    'integration-remote-head',
    'integration-remote-local'
  ]) {
    expect(screen.queryByTestId(id)).toBeNull()
  }
})
