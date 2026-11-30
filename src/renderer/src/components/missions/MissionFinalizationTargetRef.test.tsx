// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { MissionFinalization } from './MissionFinalization'

vi.mock('@/lib/axiom-client', () => ({ axiomClient: { readArtifact: vi.fn() } }))
const record = {
  outcome: 'stopped' as const,
  reason: 'target_branch_moved' as const,
  at: '2026-11-28T12:00:00Z',
  targetBranch: 'main',
  targetHead: '1'.repeat(40),
  integrationHead: '2'.repeat(40)
}
const targetRef = 'refs/remotes/origin/release'
afterEach(cleanup)

it('shows the compared ref between the target branch and the target head', () => {
  const { container, rerender } = render(
    <MissionFinalization finalization={{ ...record, targetRef }} />
  )
  expect(screen.queryByTestId('finalization-target-ref')?.textContent).toBe(targetRef)
  expect(screen.queryByTestId('finalization-target-ref')?.className).toBe('break-all font-mono')
  expect(Array.from(container.querySelectorAll('dl dt'), (node) => node.textContent)).toEqual([
    'Recorded',
    'Target branch',
    'Compared with',
    'Target head',
    'Integration head'
  ])
  rerender(<MissionFinalization finalization={{ ...record, outcome: 'ready', targetRef }} />)
  expect(screen.queryByTestId('finalization-target-ref')?.textContent).toBe(targetRef)
})

it('a missing upstream reads as gone from the remote when a ref was compared', () => {
  render(
    <MissionFinalization
      finalization={{
        ...record,
        reason: 'target_branch_not_found',
        targetRef,
        targetHead: undefined
      }}
    />
  )
  expect(
    screen.queryByText('The upstream branch of the target was not found on the remote')
  ).not.toBeNull()
  expect(screen.queryByText('The local target branch was not found')).toBeNull()
  expect(screen.queryByTestId('finalization-target-ref')?.textContent).toBe(targetRef)
  expect(screen.queryByText('Target head')?.nextElementSibling?.textContent).toBe('—')
})

it('a record without a compared ref keeps the local branch wording and no ref fact', () => {
  render(
    <MissionFinalization
      finalization={{ ...record, reason: 'target_branch_not_found', targetHead: undefined }}
    />
  )
  expect(screen.queryByText('The local target branch was not found')).not.toBeNull()
  expect(screen.queryByTestId('finalization-target-ref')).toBeNull()
  expect(screen.queryByText('Compared with')).toBeNull()
})
