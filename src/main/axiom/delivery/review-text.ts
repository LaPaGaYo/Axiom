import type { CompletionReport } from '../../../shared/axiom-contract/completion-report'
import { redactString } from '../../observability/redactor'
import { redactContext } from '../redaction/redaction'

const FULL_TEXT = '[Full text is in the local completion report.]'
const MORE_TASKS = 'Further Task sections are in the local completion report.'
const MORE_ENTRIES = 'Further entries are in the local completion report.'

export function redactReviewText(text: string): string {
  return redactString(redactContext(text).content)
}
function size(text: string): number {
  // Existing redactors can expand short labeled values; budget the transmitted form too.
  return Math.max(text.length, redactReviewText(text).length)
}

function fence(text: string): string {
  const content =
    text.length > 2000 ? `${text.slice(0, 2000 - FULL_TEXT.length - 1)}\n${FULL_TEXT}` : text
  const width = Math.max(3, ...Array.from(content.matchAll(/`+/g), (match) => match[0].length + 1))
  const edge = '`'.repeat(width)
  return `${edge}\n${content}\n${edge}`
}
function texts(label: string, values: string[]) {
  return values.length ? `${label}\n\n${values.map(fence).join('\n\n')}` : `${label}: none`
}
function taskSection(task: CompletionReport['tasks'][number]) {
  const parts = [`## Task ${task.taskId}`, fence(task.title), `Stage: ${task.stage}`]
  if (task.stage === 'INTEGRATED') {
    parts.push(
      `Candidate commit: ${task.candidate.commitSha}`,
      `Verification: ${task.verification.status}`,
      ...task.verification.checks.map(
        (check) => `${fence(check.command)}\n\nResult: ${check.result}`
      ),
      ...(task.verification.resolution
        ? [
            `Resolution: ${task.verification.resolution.verdict}\n\n${fence(task.verification.resolution.rationale)}`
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
    const width = size(entry) + 2
    if (used + width + MORE_ENTRIES.length + 2 > limit) {
      return `${result}\n\n${MORE_ENTRIES}`
    }
    result += `\n\n${entry}`
    used += width
  }
  return result
}

export function reviewText(report: CompletionReport, artifactId: string, hash: string) {
  const title =
    report.goal.objective
      .split(/\r\n|[\n\r]/)
      .map((line) =>
        line
          .replace(/\s+/g, ' ')
          .replace(/\p{Cc}/gu, '')
          .replace(/\s+/g, ' ')
          .trim()
      )
      .find(Boolean)
      ?.slice(0, 100) || `Axiom Mission ${report.mission.id}`
  const asked = [fence(report.goal.objective), 'Constraints', ...report.goal.constraints.map(fence)]
  const criteria = report.goal.criteria.map(
    (criterion) =>
      `Criterion ${criterion.index}; covered by Tasks: ${criterion.coveredBy.join(', ') || 'none'}\n\n${fence(criterion.text)}`
  )
  const risks = [
    ...report.plans.flatMap((plan) =>
      plan.risks.map(
        (risk) =>
          `Plan ${plan.id}\n\n${fence(risk.description)}${risk.mitigation === undefined ? '' : `\n\nMitigation\n\n${fence(risk.mitigation)}`}`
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
  if (size(sections.join('\n\n')) + evidence.length > 58000) {
    sections = fixed(12000)
  }
  const [goal, acceptance, riskText, howToRevert] = sections
  const tasks: string[] = []
  let remaining = 59999 - size([...sections, evidence, MORE_TASKS].join('\n\n')) - 4
  for (const task of report.tasks) {
    const text = taskSection(task)
    const width = size(text) + 2
    if (width > remaining) {
      tasks.push(MORE_TASKS)
      break
    }
    tasks.push(text)
    remaining -= width
  }
  return {
    title,
    body: `${[goal, acceptance, ...tasks, riskText, howToRevert, evidence].join('\n\n')}\n`
  }
}
