import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { OrchestrationDb } from '../runtime/orchestration/db'
import * as e2e from '../e2e-config'
import { mailboxRuntime } from './mailbox-runtime.test-support'
import { getAxiomControlPlane } from './control-plane'
import { startAxiomControlPlane, stopAxiomControlPlane } from './control-plane-boot'
import { ATTEMPT_RECONCILE_INTERVAL_MS } from './recovery/recovery-service'

let directory: string
let db: OrchestrationDb
let runtime: ReturnType<typeof mailboxRuntime>
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubEnv('AXIOM_E2E_RUN_SWEEP', undefined)
  vi.spyOn(e2e, 'getMainE2EConfig').mockReturnValue({ ...e2e.getMainE2EConfig(), enabled: false })
  directory = mkdtempSync(join(tmpdir(), 'axiom-boot-review-'))
  db = new OrchestrationDb(join(directory, 'orchestration.db'))
  runtime = mailboxRuntime(db)
})
afterEach(async () => {
  stopAxiomControlPlane(runtime)
  const plane = getAxiomControlPlane(runtime)
  await plane.effects.stop()
  await plane.verification.stop()
  db.close()
  rmSync(directory, { recursive: true, force: true })
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

it('every tick lists the Missions that wait to be merged and boot lists none', async () => {
  const plane = getAxiomControlPlane(runtime)
  const list = vi.spyOn(plane.store, 'listMissions')
  const waitingCalls = () => list.mock.calls.filter(([input]) => input.status === 'AWAITING_MERGE')
  await startAxiomControlPlane(runtime)
  await vi.advanceTimersByTimeAsync(0)
  expect(waitingCalls()).toHaveLength(0)
  await vi.advanceTimersByTimeAsync(ATTEMPT_RECONCILE_INTERVAL_MS)
  expect(waitingCalls()).toHaveLength(1)
  await vi.advanceTimersByTimeAsync(ATTEMPT_RECONCILE_INTERVAL_MS)
  expect(waitingCalls()).toHaveLength(2)
  stopAxiomControlPlane(runtime)
  await vi.advanceTimersByTimeAsync(ATTEMPT_RECONCILE_INTERVAL_MS)
  expect(waitingCalls()).toHaveLength(2)
})
