import { expect } from 'vitest'
import { arrangeProvider } from './review-provider.test-support'
import type { reviewStepFixture } from './review-step.test-support'

function outsideBlocks(body: string): string {
  let width = 0
  return body
    .split('\n')
    .filter((line) => {
      if (/^`{3,}$/.test(line)) {
        if (!width) {
          width = line.length
        } else if (line.length >= width) {
          width = 0
        }
        return false
      }
      return width === 0
    })
    .join('\n')
}

export async function assertFencedReview(
  f: Awaited<ReturnType<typeof reviewStepFixture>>,
  summary: string,
  prefix = ''
) {
  const issue = ['fixes #', '12'].join('')
  const mention = ['@', 'name'].join('')
  const limitation = `${prefix}${issue} ${mention}`
  const task = f.report.tasks[0]
  if (task.stage !== 'INTEGRATED') {
    throw new Error('Missing integrated fixture')
  }
  task.summary = summary
  task.limitations = [limitation]
  const meta = await f.put(f.report)
  f.args.record = {
    ...f.args.record,
    outcome: 'ready',
    reportArtifactId: meta.id,
    reportSha256: meta.sha256
  }
  const provider = arrangeProvider()
  provider.createReview.mockResolvedValue({
    ok: true,
    number: 7,
    url: 'https://github.com/example/repository/pull/7'
  })
  await f.run()
  expect(provider.createReview).toHaveBeenCalledOnce()
  const body = provider.createReview.mock.calls[0]?.[1].body ?? ''
  const outside = outsideBlocks(body)
  expect(outside).not.toContain(issue)
  expect(outside).not.toContain(mention)
  expect(body).toContain(summary)
  expect(body).toContain(limitation)
}
