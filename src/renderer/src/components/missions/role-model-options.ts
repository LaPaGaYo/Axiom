import { getAgentSessionOptionCatalog } from '../../../../shared/agent-session-option-catalog'
import { checkAgentLaunchModelPreferences } from '../../../../shared/agent-launch-model-preferences'
import { EffortSchema, type Effort } from '../../../../shared/axiom-contract/mission-objects'
import { isTuiAgent } from '../../../../shared/tui-agent-config'
import type { ProvidersDraft } from './providers-draft'

export type RoleModelDraft = {
  provider: ProvidersDraft['planner']
  model: string | null
  effort: Effort | null
}

export function listRoleModels(provider: string | null) {
  return provider && isTuiAgent(provider)
    ? (getAgentSessionOptionCatalog(provider)?.models.map(({ id, label }) => ({ id, label })) ?? [])
    : []
}

export function listRoleEfforts(provider: string | null, model: string | null): Effort[] {
  if (!provider || !model) {
    return [...EffortSchema.options]
  }
  if (!isTuiAgent(provider)) {
    return []
  }
  return EffortSchema.options.filter(
    (effort) => !('refusal' in checkAgentLaunchModelPreferences({ agent: provider, model, effort }))
  )
}

export function readRoleEffort(value: string): Effort | null {
  const parsed = EffortSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

export function chooseRoleProvider(
  opened: RoleModelDraft,
  draft: RoleModelDraft,
  provider: string | null
): RoleModelDraft {
  return { ...draft, provider, model: provider === opened.provider ? opened.model : null }
}

export function chooseRoleModel(draft: RoleModelDraft, model: string | null): RoleModelDraft {
  const efforts = listRoleEfforts(draft.provider, model)
  return {
    ...draft,
    model,
    effort: draft.effort && efforts.includes(draft.effort) ? draft.effort : null
  }
}
