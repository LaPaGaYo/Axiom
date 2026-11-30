import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { OrchestrationDb } from '../../runtime/orchestration/db/orchestration-db'
import { AxiomStore } from '../db/axiom-store'
import { MissionController } from '../mission-controller/mission-controller'
import { goal, provenance } from '../../../shared/axiom-contract/contract-fixtures.test-support'
import { reportArtifacts } from '../finalization/completion-report-fixture.test-support'
import { remoteGit } from '../integration/remote-repository.test-support'
import {
  completionReportText,
  type CompletionReport
} from '../../../shared/axiom-contract/completion-report'
import type { MissionFinalization } from '../../../shared/axiom-contract/mission-finalization'
import type { ReviewWrite } from './review-write'
import { reviewReport } from './review-report.test-support'
import { openDeliveryReview } from './review-step'

export async function reviewStepFixture(address = 'https://github.com/example/repository.git') {
  const repoPath = await mkdtemp(path.join(tmpdir(), 'axiom-review-'))
  const db = new OrchestrationDb(':memory:')
  const store = new AxiomStore(db)
  const missions = new MissionController(db, store)
  const { mission } = missions.createMission({
    repoId: 'repo',
    repoPath,
    targetBranch: 'main',
    goal,
    provenance
  })
  await remoteGit(repoPath, 'init')
  await remoteGit(repoPath, 'config', 'user.name', 'Review Fixture')
  await remoteGit(repoPath, 'config', 'user.email', 'fixture@example.invalid')
  await remoteGit(repoPath, 'config', 'commit.gpgSign', 'false')
  await remoteGit(repoPath, 'commit', '--allow-empty', '-m', 'Review fixture')
  await remoteGit(repoPath, 'remote', 'add', 'origin', address)
  const integrationHead = await remoteGit(repoPath, 'rev-parse', 'HEAD')
  const report = reviewReport(integrationHead)
  report.mission.id = mission.id
  const artifacts = reportArtifacts(store)
  const put = (value: CompletionReport) =>
    artifacts.put({
      missionId: mission.id,
      kind: 'completion_report',
      mediaType: 'application/json; charset=utf-8',
      createdBy: 'MissionController',
      related: [mission.id],
      content: Buffer.from(completionReportText(value))
    })
  const meta = await put(report)
  const record: MissionFinalization = {
    outcome: 'ready',
    targetBranch: 'main',
    targetRef: 'refs/remotes/origin/trunk',
    integrationHead,
    reportArtifactId: meta.id,
    reportSha256: meta.sha256,
    at: '2026-11-30T12:00:00Z'
  }
  const input = { missionId: mission.id, approvalId: 'approval-review', via: 'desktop' }
  const writes: ReviewWrite[] = []
  const args = {
    input,
    repoPath,
    integrationHead,
    artifacts,
    record,
    target: {
      remote: 'origin',
      branch: 'trunk',
      ref: 'refs/remotes/origin/trunk',
      configured: true
    },
    write: (entry: ReviewWrite) => {
      writes.push(entry)
    }
  }
  return {
    db,
    store,
    report,
    meta,
    put,
    args,
    writes,
    run: () => openDeliveryReview(args),
    rows: () =>
      writes.map(({ missionId, approvalId, via, result }) => ({
        actor: 'MissionController',
        objectKind: 'mission',
        objectId: missionId,
        before: null,
        event: result?.event,
        after: { approvalId, ...result?.after, via }
      })),
    cleanup: async () => {
      db.close()
      await rm(repoPath, { recursive: true, force: true })
    }
  }
}
