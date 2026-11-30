import {
  CompletionReportSchema,
  COMPLETION_REPORT_MEDIA_TYPE
} from '../../../shared/axiom-contract/completion-report'
import type { MissionFinalization } from '../../../shared/axiom-contract/mission-finalization'
import { sha256, type ArtifactStore } from '../artifacts/artifact-store'

export type ReviewArtifacts = Pick<ArtifactStore, 'read'>

export async function readReviewReport(
  artifacts: ReviewArtifacts,
  missionId: string,
  record: MissionFinalization
) {
  try {
    if (record.outcome !== 'ready' || !record.reportArtifactId || !record.reportSha256) {
      return
    }
    const { meta, content } = await artifacts.read(record.reportArtifactId)
    if (
      meta.kind !== 'completion_report' ||
      meta.mediaType.split(';')[0].trim() !== COMPLETION_REPORT_MEDIA_TYPE ||
      meta.missionId !== missionId ||
      meta.sha256 !== record.reportSha256 ||
      sha256(content) !== record.reportSha256
    ) {
      return
    }
    const report = CompletionReportSchema.parse(
      JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(content))
    )
    if (report.mission.id !== missionId) {
      return
    }
    return { report, artifactId: record.reportArtifactId, hash: record.reportSha256 }
  } catch {
    return undefined
  }
}
