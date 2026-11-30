import { expect, it } from 'vitest'
import { isLegalMissionTransition, MISSION_STATUSES, TERMINAL_MISSION_STATUSES } from './lifecycle'
import { MISSION_STATUS_LABELS } from './stage-labels'

it('a Mission can wait to be merged after its delivery approval and then complete', () => {
  expect(isLegalMissionTransition('READY_FOR_APPROVAL', 'AWAITING_MERGE')).toBe(true)
  expect(isLegalMissionTransition('AWAITING_MERGE', 'COMPLETED')).toBe(true)
  expect(TERMINAL_MISSION_STATUSES.has('AWAITING_MERGE')).toBe(false)
  expect(isLegalMissionTransition('AWAITING_MERGE', 'EXECUTING')).toBe(false)
})

it('a Mission that waits to be merged can be paused blocked failed and canceled like any unfinished one', () => {
  expect(MISSION_STATUSES).toContain('AWAITING_MERGE')
  for (const status of ['PAUSED', 'BLOCKED', 'FAILED', 'CANCELED'] as const) {
    expect(isLegalMissionTransition('AWAITING_MERGE', status)).toBe(true)
  }
  for (const status of ['PAUSED', 'BLOCKED'] as const) {
    expect(isLegalMissionTransition(status, 'AWAITING_MERGE')).toBe(true)
  }
})

it('the status that waits to be merged has a label in both languages', () => {
  expect(MISSION_STATUS_LABELS.AWAITING_MERGE).toEqual({ en: 'Awaiting merge', zh: '待合并' })
})
