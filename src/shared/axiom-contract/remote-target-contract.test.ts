import { expect, it } from 'vitest'
import { MissionShowParams, MissionStartParams } from './mission-params'
import { FinalizationOutcomeSchema, MissionFinalizationSchema } from './mission-finalization'

it('MissionStartParams accepts the acknowledgement and still accepts a bare mission id', () => {
  const input = { missionId: 'mission-remote', acknowledgeLocalAhead: true }
  expect(MissionStartParams.parse(input)).toEqual(input)
  expect(MissionStartParams.parse({ missionId: input.missionId })).toEqual({
    missionId: input.missionId
  })
  expect(MissionShowParams.parse(input)).toEqual({ missionId: input.missionId })
  expect(MissionStartParams.safeParse({ ...input, acknowledgeLocalAhead: 'yes' }).success).toBe(
    false
  )
  expect(
    MissionStartParams.parse({ ...input, acknowledgeLocalAhead: false }).acknowledgeLocalAhead
  ).toBe(false)
})

it('the finalization record accepts an optional target ref and still reads records without one', () => {
  const old = {
    targetBranch: 'main',
    outcome: 'stopped',
    reason: 'target_branch_not_found'
  } as const
  const next = { ...old, targetRef: 'refs/remotes/origin/main' }
  expect(FinalizationOutcomeSchema.safeParse(next).success).toBe(true)
  expect(FinalizationOutcomeSchema.parse(next)).toEqual(next)
  expect(FinalizationOutcomeSchema.parse(old)).toEqual(old)
  expect(FinalizationOutcomeSchema.safeParse({ ...next, targetRef: '' }).success).toBe(false)
  for (const record of [old, next]) {
    const timed = { ...record, at: '2026-11-28T00:00:00.000Z' }
    expect(MissionFinalizationSchema.parse(timed)).toEqual(timed)
  }
})
