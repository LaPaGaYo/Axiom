import { expect, it } from 'vitest'
import { finalizationSummary } from './finalization-reads'

const record = {
  outcome: 'stopped' as const,
  at: '2026-11-28T12:00:00Z',
  targetBranch: 'main',
  targetHead: '1'.repeat(40),
  integrationHead: '2'.repeat(40)
}
const targetRef = 'refs/remotes/origin/release'

it('a moved remote target names the ref it compared', () => {
  expect(finalizationSummary({ ...record, reason: 'target_branch_moved', targetRef })).toBe(
    'Target branch main compared with refs/remotes/origin/release at 1111111 is not contained in integration 2222222.'
  )
})

it('a missing upstream says it is gone from the remote and what to do', () => {
  expect(
    finalizationSummary({
      ...record,
      reason: 'target_branch_not_found',
      targetRef,
      targetHead: undefined
    })
  ).toBe(
    'The upstream branch of target main (refs/remotes/origin/release) was not found on the remote. Restore it on the remote or correct the upstream to retry finalization.'
  )
})

it('without a compared ref both target sentences stay as before', () => {
  expect(finalizationSummary({ ...record, reason: 'target_branch_moved' })).toBe(
    'Target branch main at 1111111 is not contained in integration 2222222.'
  )
  expect(
    finalizationSummary({ ...record, reason: 'target_branch_not_found', targetHead: undefined })
  ).toBe('Local target branch main was not found. Restore the branch to retry finalization.')
})
