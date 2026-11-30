import type { CompletionReport } from '../../../shared/axiom-contract/completion-report'
import { sliceAtCodeUnitLimit } from '../../../shared/surrogate-safe-text-slice'
import { redactString } from '../../observability/redactor'
import { redactContext } from '../redaction/redaction'

const FULL_TEXT = '[Full text is in the local completion report.]'
const MORE_TASKS = 'Further Task sections are in the local completion report.'
const MORE_ENTRIES = 'Further entries are in the local completion report.'

export function redactReviewText(text: string): string {
  return redactString(redactContext(text).content)
}
function fence(text: string): string {
  const content =
    text.length > 2000
      ? `${sliceAtCodeUnitLimit(text, 2000 - FULL_TEXT.length - 1)}\n${FULL_TEXT}`
      : text
  const width = Math.max(3, ...Array.from(content.matchAll(/`+/g), (match) => match[0].length + 1))
  const edge = '`'.repeat(width)
  return `${edge}\n${content}\n${edge}`
}
function taskSection(task: CompletionReport['tasks'][number], block: (text: string) => string) {
  const texts = (label: string, values: string[]) =>
    values.length ? `${label}\n\n${values.map(block).join('\n\n')}` : `${label}: none`
  const parts = [`## Task ${task.taskId}`, block(task.title), `Stage: ${task.stage}`]
  if (task.stage === 'INTEGRATED') {
    parts.push(
      `Candidate commit: ${task.candidate.commitSha}`,
      `Verification: ${task.verification.status}`,
      ...task.verification.checks.map(
        (check) => `${block(check.command)}\n\nResult: ${check.result}`
      ),
      ...(task.verification.resolution
        ? [
            `Resolution: ${task.verification.resolution.verdict}\n\n${block(task.verification.resolution.rationale)}`
          ]
        : []),
      `Merged-tree regression: ${task.integration.regressionStatus}`,
      `Merge commit: ${task.integration.mergeCommit}`,
      texts('Summary', [task.summary]),
      texts('Limitations', task.limitations),
      texts('Risks', task.risks),
      texts('Follow-ups', task.followUps)
    )
  }
  parts.push(
    texts(
      'Open questions',
      task.openQuestions.map((question) => question.text)
    )
  )
  if (task.cancelRationale !== undefined) {
    parts.push(texts('Cancel rationale', [task.cancelRationale]))
  }
  return parts.join('\n\n')
}

function section(heading: string, entries: string[], limit = Infinity) {
  let result = heading
  let used = heading.length
  for (const entry of entries) {
    const width = entry.length + 2
    if (used + width + MORE_ENTRIES.length + 2 > limit) {
      return `${result}\n\n${MORE_ENTRIES}`
    }
    result += `\n\n${entry}`
    used += width
  }
  return result
}

export function reviewText(report: CompletionReport, artifactId: string, hash: string) {
  let redacted = false
  const redact = (text: string) => {
    const content = redactReviewText(text)
    redacted ||= content !== text
    return content
  }
  // Redact each authored text alone so a cross-line rule cannot consume a fence.
  const block = (text: string) => fence(redact(text))
  const line = report.goal.objective
    .split(/\r\n|[\n\r]/)
    .map((line) =>
      line
        .replace(/\s+/g, ' ')
        .replace(/\p{Cc}/gu, '')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .find(Boolean)
  const title = line
    ? sliceAtCodeUnitLimit(redact(line), 100)
    : `Axiom Mission ${report.mission.id}`
  const asked = [block(report.goal.objective), 'Constraints', ...report.goal.constraints.map(block)]
  const criteria = report.goal.criteria.map(
    (criterion) =>
      `Criterion ${criterion.index}; covered by Tasks: ${criterion.coveredBy.join(', ') || 'none'}\n\n${block(criterion.text)}`
  )
  const risks = [
    ...report.plans.flatMap((plan) =>
      plan.risks.map(
        (risk) =>
          `Plan ${plan.id}\n\n${block(risk.description)}${risk.mitigation === undefined ? '' : `\n\nMitigation\n\n${block(risk.mitigation)}`}`
      )
    ),
    ...report.risks.map(
      (risk) =>
        `${risk.kind}: Task ${risk.taskId}, ${risk.kind === 'bypass_posture' ? `Attempt ${risk.seq}` : `verification ${risk.runId}`}`
    )
  ]
  const revert = [
    'Revert the following merge commits after reviewing their changes:',
    ...report.commits.promoted
  ]
  const evidence = `Full evidence is in the local completion report: ${artifactId} (sha256 ${hash}).`
  const fixed = (limit?: number) => [
    section('## What was asked', asked, limit),
    section('## Acceptance criteria', criteria, limit),
    section('## Plan and report risks', risks, limit),
    section('## How to revert', revert, limit)
  ]
  let sections = fixed()
  // Bound non-Task lists too: the local report can be much larger than a hosted review.
  if (sections.join('\n\n').length + evidence.length > 58000) {
    sections = fixed(12000)
  }
  const [goal, acceptance, riskText, howToRevert] = sections
  const tasks: string[] = []
  let remaining = 59999 - [...sections, evidence, MORE_TASKS].join('\n\n').length - 4
  for (const task of report.tasks) {
    const text = taskSection(task, block)
    const width = text.length + 2
    if (width > remaining) {
      tasks.push(MORE_TASKS)
      break
    }
    tasks.push(text)
    remaining -= width
  }
  return {
    title,
    body: `${[goal, acceptance, ...tasks, riskText, howToRevert, evidence].join('\n\n')}\n`,
    redacted
  }
}
