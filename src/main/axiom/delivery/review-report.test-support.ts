import { CompletionReportSchema } from '../../../shared/axiom-contract/completion-report'
import { FINALIZATION_GATE_IDS } from '../../../shared/axiom-contract/mission-finalization'
import { integrationHead } from '../finalization/finalization-fixture.test-support'

// Pure text tests reuse the existing report fixture identity; execution tests supply their Git head.
export function reviewReport(head = integrationHead, text = (label: string) => label) {
  return CompletionReportSchema.parse({
    version: 1,
    mission: { id: 'mission-review', repoId: 'repo', targetBranch: 'main' },
    goal: {
      id: 'goal',
      revision: 1,
      objective: text('Objective'),
      constraints: [text('Constraint')],
      criteria: [{ index: 0, text: text('Criterion'), coveredBy: ['task-review'] }],
      revisions: []
    },
    plans: [
      {
        id: 'plan',
        revision: 1,
        status: 'APPROVED',
        goalRevisionId: 'goal',
        provenance: { kind: 'user', actor: 'test' },
        taskIds: ['task-review'],
        risks: [{ id: 'risk', description: text('Plan risk'), mitigation: text('Mitigation') }]
      }
    ],
    tasks: [
      {
        taskId: 'task-review',
        planTaskId: 'T1',
        planRevisionId: 'plan',
        title: text('Task title'),
        kind: 'task',
        stage: 'INTEGRATED',
        attempts: [],
        runs: [],
        candidate: { id: 'candidate', commitSha: head, treeSha: head },
        summary: text('Summary'),
        limitations: [text('Limitation')],
        risks: [text('Task risk')],
        followUps: [text('Follow-up')],
        verification: {
          runId: 'verification',
          status: 'PASS',
          verifier: 'test',
          toolVersions: {},
          checks: [{ command: text('Command'), result: 'pass', criteria: [0] }],
          resolution: {
            verdict: 'PASS',
            rationale: text('Resolution'),
            at: '2026-11-30T12:00:00Z'
          },
          artifacts: []
        },
        integration: {
          batchId: 'batch',
          baseCommit: head,
          mergeCommit: head,
          regressionRunId: 'regression',
          regressionStatus: 'PASS'
        },
        openQuestions: [{ source: 'message', id: 'question', text: text('Question') }],
        cancelRationale: text('Cancel rationale')
      }
    ],
    decisions: [],
    gate: FINALIZATION_GATE_IDS.map((id) => ({ id, pass: true, evidence: [] })),
    commits: { integrationHead: head, targetHead: head, promoted: [head] },
    risks: [{ kind: 'human_resolved_verification', taskId: 'task-review', runId: 'verification' }]
  })
}
