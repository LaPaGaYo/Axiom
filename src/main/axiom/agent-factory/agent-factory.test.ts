import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  goal,
  makeProposal,
  policy,
  provenance
} from '../../../shared/axiom-contract/contract-fixtures.test-support'
import { canonicalAgentSpec } from '../../../shared/axiom-contract/agent-spec'
import { RoutingPolicySchema, type TaskSpec } from '../../../shared/axiom-contract/mission-objects'
import { OrchestrationDb } from '../../runtime/orchestration/db/orchestration-db'
import * as generated from '../../runtime/orchestration/db/generated-id'
import { gitExecFileAsync } from '../../git/runner'
import { gitOptionsForWorktree } from '../../git/git-runtime-options'
import { AxiomStore } from '../db/axiom-store'
import { MissionController } from '../mission-controller/mission-controller'
import { ArtifactStore, sha256 } from '../artifacts/artifact-store'
import { ContextBuilder } from '../context-builder/context-builder'
import { RulesEngine } from '../decision-engine/rules-engine'
import { AgentFactory, buildWorkerContracts } from './agent-factory'
import { PROVIDER_SELECTION_RULES } from './provider-selection'

let root: string
let db: OrchestrationDb
let store: AxiomStore
let factory: AgentFactory
let missionId: string
let goalRevisionId: string
let taskId: string
let contextPackageId: string
let taskSpec: TaskSpec
let installed: string[]
let engine: RulesEngine

beforeEach(async () => {
  let next = 0
  vi.spyOn(generated, 'generateId').mockImplementation(
    (prefix) => `${prefix}_${String(++next).padStart(12, '0')}`
  )
  root = await mkdtemp(path.join(tmpdir(), 'axiom-factory-'))
  const git = (args: string[]) => gitExecFileAsync(args, gitOptionsForWorktree(root))
  await git(['init'])
  await git(['symbolic-ref', 'HEAD', 'refs/heads/main'])
  await writeFile(path.join(root, 'AGENTS.md'), 'Fixture rules: keep tests.\n')
  await git(['add', 'AGENTS.md'])
  await git([
    '-c',
    'user.name=Fixture',
    '-c',
    'user.email=fixture@example.test',
    'commit',
    '--no-gpg-sign',
    '-m',
    'fixture'
  ])
  db = new OrchestrationDb(':memory:')
  store = new AxiomStore(db)
  const controller = new MissionController(db, store)
  const created = controller.createMission({
    repoId: 'repo',
    repoPath: root,
    targetBranch: 'main',
    goal,
    policy,
    provenance
  })
  missionId = created.mission.id
  goalRevisionId = created.goalRevision.id
  const plan = controller.proposePlan({
    missionId,
    planRevision: { ...makeProposal(), goalRevisionId },
    provenance
  })
  controller.approvePlan({ planRevisionId: plan.id, resolver: 'tester', provenance })
  const task = controller.listTasks({ missionId }).find((t) => t.spec.id === 'T04')
  if (!task) {
    throw new Error('fixture T04 missing')
  }
  taskId = task.taskId
  taskSpec = task.spec
  const context = await new ContextBuilder(
    store,
    new ArtifactStore(store, path.join(root, 'artifacts'))
  ).build({ missionId, taskId })
  contextPackageId = context.packageId
  installed = ['codex', 'claude', 'antigravity', 'claude-agent-teams']
  engine = new RulesEngine(PROVIDER_SELECTION_RULES)
  factory = new AgentFactory(store, engine, async () => installed)
})
afterEach(async () => {
  vi.restoreAllMocks()
  db?.close()
  await rm(root, { recursive: true, force: true })
})
const build = () => factory.build({ missionId, role: 'worker', taskId, contextPackageId })
const events = () =>
  store.listAuditEvents({ missionId }).filter((e) => e.event === 'agent_spec.created')
function routing(input: unknown) {
  const current = store.getPolicy(missionId)!
  store.upsertPolicy(missionId, { ...current, routing: RoutingPolicySchema.parse(input) })
}
function patchTask(patch: Partial<TaskSpec>) {
  db.db
    .prepare('UPDATE task_stages SET spec = ? WHERE task_id = ?')
    .run(JSON.stringify({ ...taskSpec, ...patch }), taskId)
}

describe('AgentFactory', () => {
  it('passes resolved criteria to Workers while keeping persisted legacy Tasks unchanged', async () => {
    patchTask({ acceptanceCriteria: ['Checks pass'], requiredEvidence: ['pnpm test'] })
    const before = store.getTaskStage(taskId)
    expect((await build()).spec).toMatchObject({
      acceptanceCriteria: [
        { text: 'Checks pass', check: { kind: 'human' } },
        { text: 'Command passes: pnpm test', check: { kind: 'command', command: 'pnpm test' } }
      ]
    })
    expect(store.getTaskStage(taskId)).toEqual(before)
  })
  it('content-addresses fixture T04 with one row and audit, preserving all other state', async () => {
    const before = store.getTaskStage(taskId)
    const first = await build()
    expect(await build()).toEqual(first)
    expect(first.id).toBe(`spec_${sha256(canonicalAgentSpec(first.spec))}`)
    expect(first.id).not.toBe(
      `spec_${sha256(canonicalAgentSpec(first.spec).replace('"endpointProfile":"subscription"', '"endpointProfile":"api-key:example"'))}`
    )
    expect(first.spec).toMatchObject({
      role: 'worker',
      provider: 'claude',
      model: 'policy-default',
      endpointProfile: 'subscription',
      acceptanceCriteria: [
        { text: 'Checks pass', check: { kind: 'command', command: 'pnpm test' } }
      ],
      capabilities: ['src'],
      budget: { maxRuntimeMinutes: 120 },
      reasoning: { effort: 'medium' },
      permissions: { write: ['src/storage/'] },
      selection: {
        installed: ['claude', 'codex', 'antigravity'],
        chosen: 'claude',
        ranked: ['claude', 'codex', 'antigravity']
      }
    })
    expect(canonicalAgentSpec(first.spec)).not.toMatch(/maxAttempts|claude-agent-teams/)
    expect(store.listAgentSpecs(missionId)).toHaveLength(1)
    expect(store.getAgentSpec(first.id)?.spec).toEqual(first.spec)
    expect(store.getAgentSpec('missing')).toBeUndefined()
    expect(events()).toHaveLength(1)
    expect(events()[0].after).toEqual(first.spec.selection)
    expect(store.getTaskStage(taskId)).toEqual(before)
    expect(db.db.prepare('SELECT * FROM attempt_bindings').all()).toEqual([])
    installed = ['antigravity', 'claude', 'codex', 'claude']
    expect((await build()).id).toBe(first.id)
    if (process.env.AXIOM_SPEC_EXAMPLE) {
      await writeFile(
        path.join(process.env.AXIOM_SPEC_EXAMPLE, 'm2-03-spec-example.json'),
        JSON.stringify(first, null, 2)
      )
    }
  })
  it('persists and audits the D57 medium-risk certification selection', async () => {
    installed = ['claude', 'codex', 'gemini', 'antigravity', 'opencode']
    patchTask({ risk: 'medium' })
    const { id, spec } = await build()
    expect(spec.selection).toMatchObject({
      chosen: 'claude',
      ranked: ['claude', 'codex', 'antigravity'],
      filtered: [
        { provider: 'gemini', reason: 'not_certified' },
        { provider: 'opencode', reason: 'tier_too_low' }
      ]
    })
    expect(store.getAgentSpec(id)?.spec).toEqual(spec)
    expect(events()[0].after).toEqual(spec.selection)
  })
  it('applies high-risk tiers before preferences and carries Task budget overrides', async () => {
    routing({ preferredProviders: ['antigravity'], models: { claude: 'configured-model' } })
    patchTask({ risk: 'high', budget: { maxRuntimeMinutes: 9, maxTokens: 300 } })
    const { spec } = await build()
    expect(spec).toMatchObject({
      provider: 'claude',
      model: 'configured-model',
      reasoning: { effort: 'high' },
      budget: { maxRuntimeMinutes: 9, maxTokens: 300 }
    })
    expect(spec.selection.ranked).toEqual(['claude', 'codex'])
    expect(spec.selection.filtered).toContainEqual({
      provider: 'antigravity',
      reason: 'tier_too_low'
    })
  })
  it('changes identity with routing and records disallowed and unavailable candidates', async () => {
    const first = await build()
    routing({ disallowedProviders: ['codex'], preferredProviders: ['antigravity'] })
    const next = await build()
    expect(next.id).not.toBe(first.id)
    expect(next.spec.selection).toMatchObject({
      chosen: 'antigravity',
      ranked: ['antigravity', 'claude']
    })
    expect(next.spec.selection.filtered).toContainEqual({ provider: 'codex', reason: 'disallowed' })
    expect(next.spec.selection.filtered).toContainEqual({
      provider: 'opencode',
      reason: 'not_installed'
    })
    expect(store.listAgentSpecs(missionId)).toHaveLength(2)
  })
  it('fails without writes when nothing is eligible', async () => {
    installed = []
    await expect(build()).rejects.toMatchObject({
      code: 'no_eligible_provider',
      data: { installed: [] }
    })
    expect(store.listAgentSpecs(missionId)).toEqual([])
    expect(events()).toEqual([])
    installed = ['claude-agent-teams', 'antigravity']
    routing({ disallowedProviders: ['antigravity'] })
    await expect(build()).rejects.toMatchObject({ code: 'no_eligible_provider' })
    expect(events()).toEqual([])
  })
  it('makes read-only planner contracts with tier A only', async () => {
    routing({ preferredProviders: ['antigravity', 'codex'] })
    const { spec } = await factory.build({ missionId, role: 'planner', goalRevisionId })
    expect(spec).toMatchObject({
      role: 'planner',
      goalRevisionId,
      capabilities: ['planning'],
      provider: 'codex',
      endpointProfile: 'subscription',
      reasoning: { effort: 'high' },
      permissions: { write: [] },
      workspace: { strategy: 'planner-worktree' }
    })
    expect(spec.selection.ranked).toEqual(['codex', 'claude'])
    expect(spec.selection.filtered).toContainEqual({
      provider: 'antigravity',
      reason: 'tier_too_low'
    })
    installed = ['antigravity']
    await expect(
      factory.build({ missionId, role: 'planner', goalRevisionId })
    ).rejects.toMatchObject({ code: 'no_eligible_provider' })
  })
  it('rejects missing or foreign Task, ContextPackage, GoalRevision and Mission references', async () => {
    await expect(
      factory.build({ missionId, role: 'worker', taskId: 'missing', contextPackageId })
    ).rejects.toMatchObject({ code: 'task_not_found' })
    await expect(
      factory.build({ missionId, role: 'worker', taskId, contextPackageId: 'missing' })
    ).rejects.toMatchObject({ code: 'invalid_argument' })
    db.db
      .prepare('UPDATE context_packages SET task_id = ? WHERE id = ?')
      .run('other', contextPackageId)
    await expect(build()).rejects.toMatchObject({ code: 'invalid_argument' })
    db.db.prepare('UPDATE task_stages SET mission_id = ? WHERE task_id = ?').run('other', taskId)
    await expect(build()).rejects.toMatchObject({ code: 'task_not_found' })
    await expect(
      factory.build({ missionId, role: 'planner', goalRevisionId: 'missing' })
    ).rejects.toMatchObject({ code: 'goal_revision_not_found' })
    db.db
      .prepare('UPDATE goal_revisions SET mission_id = ? WHERE id = ?')
      .run('other', goalRevisionId)
    await expect(
      factory.build({ missionId, role: 'planner', goalRevisionId })
    ).rejects.toMatchObject({ code: 'goal_revision_not_found' })
    db.db.prepare('DELETE FROM mission_policies WHERE mission_id = ?').run(missionId)
    await expect(build()).rejects.toMatchObject({ code: 'mission_not_found' })
    await expect(
      factory.build({ missionId: 'missing', role: 'planner', goalRevisionId })
    ).rejects.toMatchObject({ code: 'mission_not_found' })
    expect(events()).toEqual([])
  })
  it('rejects an engine that violates the eligible permutation', async () => {
    routing({ disallowedProviders: ['codex'] })
    vi.spyOn(engine, 'rank').mockReturnValue({
      ranked: ['codex', 'claude', 'antigravity'],
      confidence: 1,
      rationale: 'bad advice',
      engine: 'rules'
    })
    await expect(build()).rejects.toMatchObject({ code: 'invalid_argument' })
    expect(store.listAgentSpecs(missionId)).toEqual([])
    expect(events()).toEqual([])
  })
  it('rolls back the row if its audit fails and rejects inconsistent stored indexes', async () => {
    const audit = vi.spyOn(store, 'appendAuditEvent').mockImplementation(() => {
      throw new Error('audit failure')
    })
    await expect(build()).rejects.toThrow('audit failure')
    expect(store.listAgentSpecs(missionId)).toEqual([])
    audit.mockRestore()
    const { id } = await build()
    db.db.prepare('UPDATE agent_specs SET provider = ? WHERE id = ?').run('codex', id)
    expect(() => store.getAgentSpec(id)).toThrow('Invalid stored AgentSpec')
  })
  it('derives sorted unique capabilities and falls back to the 45-minute default', async () => {
    const current = store.getPolicy(missionId)!
    store.upsertPolicy(missionId, { ...current, budget: { maxTokens: 123 } })
    patchTask({ scope: { allowedPaths: ['src/a.ts', 'docs/', 'src/b.ts'] } })
    expect((await build()).spec).toMatchObject({
      capabilities: ['docs', 'src'],
      budget: { maxRuntimeMinutes: 45, maxTokens: 123 }
    })
  })
})

describe('Mission role routing evidence', () => {
  const planner = () => factory.build({ missionId, role: 'planner', goalRevisionId })

  it('a Worker on a fallback provider gets the model of that provider and the effort of the role', async () => {
    routing({
      roles: { worker: { provider: 'claude', model: 'sonnet', effort: 'xhigh' } },
      models: { codex: 'gpt-5.5' }
    })
    factory = new AgentFactory(
      store,
      engine,
      async () => ['claude', 'codex'],
      (provider) => provider !== 'claude'
    )
    expect((await build()).spec).toMatchObject({
      provider: 'codex',
      model: 'gpt-5.5',
      reasoning: { effort: 'xhigh' }
    })
  })

  it('a Planner on a fallback provider gets the model of that provider', async () => {
    routing({
      roles: { planner: { provider: 'claude', model: 'opus', effort: 'low' } },
      models: { codex: 'gpt-5.5' }
    })
    factory = new AgentFactory(
      store,
      engine,
      async () => ['claude', 'codex'],
      (provider) => provider !== 'claude'
    )
    expect((await planner()).spec).toMatchObject({
      provider: 'codex',
      model: 'gpt-5.5',
      reasoning: { effort: 'low' }
    })
  })

  it('a fallback provider without a model of its own runs the harness default', async () => {
    routing({ roles: { worker: { provider: 'claude', model: 'sonnet', effort: 'high' } } })
    installed = ['codex']
    expect((await build()).spec).toMatchObject({
      provider: 'codex',
      model: 'policy-default',
      reasoning: { effort: 'high' }
    })
  })

  it('the role model is used when the role provider is the one chosen', async () => {
    routing({
      roles: {
        planner: { provider: 'claude', model: 'opus', effort: 'xhigh' },
        worker: { provider: 'codex', model: 'gpt-5.5', effort: 'low' }
      },
      models: { claude: 'sonnet', codex: 'gpt-5.2-codex' }
    })
    expect((await planner()).spec).toMatchObject({ provider: 'claude', model: 'opus' })
    expect((await build()).spec).toMatchObject({
      provider: 'codex',
      model: 'gpt-5.5',
      reasoning: { effort: 'low' }
    })
  })

  it('a role model without a role provider goes to whichever provider is chosen', async () => {
    routing({
      roles: { planner: { model: 'role-model' }, worker: { model: 'role-model', effort: 'low' } },
      models: { claude: 'sonnet', codex: 'gpt-5.5' }
    })
    for (const provider of ['claude', 'codex']) {
      installed = [provider]
      expect((await planner()).spec).toMatchObject({ provider, model: 'role-model' })
      expect((await build()).spec).toMatchObject({
        provider,
        model: 'role-model',
        reasoning: { effort: 'low' }
      })
    }
  })

  it('does not change a Planner contract by observing its own prior build', async () => {
    const first = await planner()
    expect(await planner()).toEqual(first)
    expect(events()).toHaveLength(1)
  })

  it('resolves per-role model and effort ahead of provider defaults', async () => {
    patchTask({ risk: 'high' })
    routing({
      roles: {
        planner: { provider: 'codex', model: 'planner-model', effort: 'xhigh' },
        worker: { provider: 'claude', model: 'worker-model', effort: 'low' }
      },
      models: { codex: 'legacy-codex', claude: 'legacy-claude' }
    })
    expect((await planner()).spec).toMatchObject({
      provider: 'codex',
      model: 'planner-model',
      reasoning: { effort: 'xhigh' }
    })
    expect((await build()).spec).toMatchObject({
      provider: 'claude',
      model: 'worker-model',
      reasoning: { effort: 'low' }
    })
  })

  it('uses the active approved Plan provider ahead of newer Planner AgentSpecs', async () => {
    routing({ roles: { planner: { provider: 'codex' } } })
    await planner()
    const planId = store.getMission(missionId)!.activePlanRevisionId
    db.db
      .prepare('UPDATE plan_revisions SET provenance = ? WHERE id = ?')
      .run(JSON.stringify({ ...provenance, kind: 'planner', actor: 'claude' }), planId)
    expect(await factory.selectWorkerProvider({ missionId, taskId })).toBe('codex')
    const result = await build()
    expect(result.spec.provider).toBe('codex')
    expect(result.spec.selection.crossProvider).toEqual({
      plannerProvider: 'claude',
      applied: true
    })
    expect(events().at(-1)?.after).toEqual(result.spec.selection)
  })

  it.each(['PROPOSED', 'APPROVED'] as const)(
    'falls back to the newest Planner AgentSpec when the %s Plan has no usable provider',
    async (status) => {
      routing({ roles: { planner: { provider: 'claude' } } })
      const first = await planner()
      routing({ roles: { planner: { provider: 'codex' } } })
      const second = await planner()
      db.db
        .prepare('UPDATE agent_specs SET created_at = ? WHERE id = ?')
        .run('2026-10-26 10:00:00', first.id)
      db.db
        .prepare('UPDATE agent_specs SET created_at = ? WHERE id = ?')
        .run('2026-10-26 10:01:00', second.id)
      const planId = store.getMission(missionId)!.activePlanRevisionId
      db.db
        .prepare('UPDATE plan_revisions SET status = ?, provenance = ? WHERE id = ?')
        .run(
          status,
          JSON.stringify({ ...provenance, actor: status === 'PROPOSED' ? 'claude' : 'henry' }),
          planId
        )
      expect(await factory.selectWorkerProvider({ missionId, taskId })).toBe('claude')
      expect((await build()).spec.selection.crossProvider).toEqual({
        plannerProvider: 'codex',
        applied: true
      })
    }
  )

  it('records an unknown Planner provider when no Planner evidence exists', async () => {
    const first = await build()
    const second = await build()
    expect(first).toEqual(second)
    expect(first.spec.selection.crossProvider).toEqual({ plannerProvider: null, applied: false })
    expect(events()[0].after).toEqual(first.spec.selection)
  })

  it('uses creation audit order when Planner spec timestamps tie', async () => {
    routing({ roles: { planner: { provider: 'claude' } } })
    const first = await planner()
    routing({ roles: { planner: { provider: 'codex' } } })
    const second = await planner()
    const firstRecord = store.getAgentSpec(first.id)!
    const secondRecord = store.getAgentSpec(second.id)!
    // Opaque content hashes break timestamp ties in store order, not creation order.
    vi.spyOn(store, 'listAgentSpecs').mockReturnValue([
      { ...secondRecord, createdAt: firstRecord.createdAt },
      firstRecord
    ])
    expect((await build()).spec.selection.crossProvider).toEqual({
      plannerProvider: 'codex',
      applied: true
    })
  })

  it('audits why an explicit role provider was unavailable', async () => {
    routing({ roles: { worker: { provider: 'claude' } } })
    factory = new AgentFactory(
      store,
      engine,
      async () => ['claude', 'codex'],
      (provider) => provider !== 'claude'
    )
    expect(await factory.selectWorkerProvider({ missionId, taskId })).toBe('codex')
    const { spec } = await build()
    expect(spec.selection.roleProviderUnavailable).toBe('no_account')
    expect(events()[0].after).toEqual(spec.selection)
  })

  it.each(['planner', 'worker'] as const)(
    'refuses %s admission without a Claude account',
    async (role) => {
      factory = new AgentFactory(
        store,
        engine,
        async () => ['claude'],
        () => false
      )
      await expect(role === 'worker' ? build() : planner()).rejects.toMatchObject({
        code: 'no_eligible_provider',
        message: 'No Claude account selected. Add a Claude account in Settings › Accounts.',
        data: { filtered: expect.arrayContaining([{ provider: 'claude', reason: 'no_account' }]) }
      })
      expect(store.listAgentSpecs(missionId)).toEqual([])
      expect(events()).toEqual([])
    }
  )
})

it('chooses the worker channel without persisting a terminal contract first', async () => {
  installed = ['codex']
  const builder = new ContextBuilder(store, new ArtifactStore(store, path.join(root, 'artifacts')))
  const buildContext = vi.spyOn(builder, 'build')
  const contexts = vi.spyOn(store, 'insertContextPackage')
  const specs = vi.spyOn(store, 'insertAgentSpec')
  const before = store.listAuditEvents({ missionId })
  expect(await factory.selectWorkerProvider({ missionId, taskId })).toBe('codex')
  expect(store.listAuditEvents({ missionId })).toEqual(before)
  expect(contexts).not.toHaveBeenCalled()
  expect(specs).not.toHaveBeenCalled()
  const result = await buildWorkerContracts(builder, factory, missionId, taskId)
  expect(buildContext).toHaveBeenCalledWith({
    missionId,
    taskId,
    channel: 'headless',
    provider: 'codex'
  })
  expect(contexts).toHaveBeenCalledOnce()
  expect(specs).toHaveBeenCalledOnce()
  expect(store.getAgentSpec(result.agentSpecId)?.spec).toMatchObject({
    contextPackageId: result.contextPackageId
  })
  expect(result.contextPackageId).not.toBe(contextPackageId)
})
it('refuses a provider change between selection and the final contract', async () => {
  installed = ['codex']
  const builder = new ContextBuilder(store, new ArtifactStore(store, path.join(root, 'artifacts')))
  const buildContext = builder.build.bind(builder)
  vi.spyOn(builder, 'build').mockImplementation(async (input) => {
    const result = await buildContext(input)
    installed = ['claude']
    return result
  })
  await expect(buildWorkerContracts(builder, factory, missionId, taskId)).rejects.toThrow(
    'provider changed during admission'
  )
})
