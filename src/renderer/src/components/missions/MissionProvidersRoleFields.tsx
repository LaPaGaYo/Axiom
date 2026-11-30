import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { translate } from '@/i18n/i18n'
import {
  chooseRoleModel,
  listRoleEfforts,
  listRoleModels,
  readRoleEffort,
  type RoleModelDraft
} from './role-model-options'

// NUL cannot be part of a CLI model argument; this value stays inside the select.
const MODEL_DEFAULT = '\0provider-default'

export function MissionProvidersRoleFields({
  id,
  draft,
  modelLabel,
  effortLabel,
  busy,
  onChange
}: {
  id: string
  draft: RoleModelDraft
  modelLabel: string
  effortLabel: string
  busy: boolean
  onChange: (next: RoleModelDraft) => void
}) {
  const models = listRoleModels(draft.provider)
  const efforts = listRoleEfforts(draft.provider, draft.model)
  const effortLabels = {
    low: translate('missions.providersEffortLow', 'Low'),
    medium: translate('missions.providersEffortMedium', 'Medium'),
    high: translate('missions.providersEffortHigh', 'High'),
    xhigh: translate('missions.providersEffortXhigh', 'Extra high')
  }
  const modelHint = !draft.provider
    ? translate('missions.providersModelNeedsProvider', 'Choose a provider to choose its model.')
    : null
  const effortHint = !efforts.length
    ? translate('missions.providersEffortNone', 'This model has no effort setting.')
    : draft.effort && !draft.model
      ? translate(
          'missions.providersEffortNeedsModel',
          'Without a model, the effort applies only to Codex and Claude Workers on macOS and Linux and to a Claude Planner. Every other launch then uses the default of its provider.'
        )
      : null
  return (
    <>
      <div className="space-y-2">
        <Label htmlFor={`${id}-model`}>{modelLabel}</Label>
        <Select
          value={draft.model ?? MODEL_DEFAULT}
          disabled={busy || (!draft.provider && !draft.model)}
          onValueChange={(value) => {
            // Radix can report an empty value while its options change.
            if (
              value === MODEL_DEFAULT ||
              models.some((model) => model.id === value) ||
              (draft.model && value === draft.model)
            ) {
              onChange(chooseRoleModel(draft, value === MODEL_DEFAULT ? null : value))
            }
          }}
        >
          <SelectTrigger
            id={`${id}-model`}
            size="sm"
            aria-describedby={modelHint ? `${id}-model-hint` : undefined}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={MODEL_DEFAULT}>
              {translate('missions.providersModelDefault', 'Provider default')}
            </SelectItem>
            {models.map((model) => (
              <SelectItem key={model.id} value={model.id}>
                {model.label}
              </SelectItem>
            ))}
            {draft.model && !models.some((model) => model.id === draft.model) && (
              <SelectItem value={draft.model}>
                {draft.provider
                  ? translate('missions.providersModelNotListed', '{{model}} (not in the list)', {
                      model: draft.model
                    })
                  : draft.model}
              </SelectItem>
            )}
          </SelectContent>
        </Select>
        {modelHint && (
          <p id={`${id}-model-hint`} className="text-xs text-muted-foreground">
            {modelHint}
          </p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${id}-effort`}>{effortLabel}</Label>
        <Select
          value={draft.effort ?? 'default'}
          disabled={busy || (!efforts.length && !draft.effort)}
          onValueChange={(value) => {
            const effort = readRoleEffort(value)
            if (value === 'default' || effort !== null) {
              onChange({ ...draft, effort })
            }
          }}
        >
          <SelectTrigger
            id={`${id}-effort`}
            size="sm"
            aria-describedby={effortHint ? `${id}-effort-hint` : undefined}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="default">
              {translate('missions.providersEffortDefault', 'Default')}
            </SelectItem>
            {efforts.map((effort) => (
              <SelectItem key={effort} value={effort}>
                {effortLabels[effort]}
              </SelectItem>
            ))}
            {draft.effort && !efforts.includes(draft.effort) && (
              <SelectItem value={draft.effort}>
                {translate(
                  'missions.providersEffortNotOffered',
                  '{{effort}} (not offered by this model)',
                  { effort: effortLabels[draft.effort] }
                )}
              </SelectItem>
            )}
          </SelectContent>
        </Select>
        {effortHint && (
          <p id={`${id}-effort-hint`} className="text-xs text-muted-foreground">
            {effortHint}
          </p>
        )}
      </div>
    </>
  )
}
