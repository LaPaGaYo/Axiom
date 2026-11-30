import { expect, it } from 'vitest'
import { reviewReport } from './review-report.test-support'
import { reviewText } from './review-text'
import { sha256 } from '../artifacts/artifact-store'

const artifactId = 'art-local-report'
const hash = sha256('local report')
const render = (report = reviewReport()) => reviewText(report, artifactId, hash)

it('the review title is the first line of the objective cut to one hundred characters', () => {
  const report = reviewReport()
  report.goal.objective = `\n \t\n A\t title\u0000  ${'x'.repeat(110)}\nSecond line`
  expect(render(report).title).toBe(`A title ${'x'.repeat(92)}`)
  report.goal.objective = 'Words \u0000 between'
  expect(render(report).title).toBe('Words between')
  report.goal.objective = '\n\u0000 \t\n'
  expect(render(report).title).toBe(`Axiom Mission ${report.mission.id}`)
})

it('every text a model or a person wrote sits in a fence longer than its own backticks', () => {
  const texts: string[] = []
  const report = reviewReport(undefined, (label) => {
    const value = `${label}\n\`\`\`\n\`\`\`\`\`\nend`
    texts.push(value)
    return value
  })
  const { body } = render(report)
  for (const value of texts) {
    expect(body).toContain(`\`\`\`\`\`\`\n${value}\n\`\`\`\`\`\``)
  }
  expect(body).toContain('Candidate commit:')
  expect(body).toContain('Verification: PASS')
  expect(body).toContain('Result: pass')
  expect(body).toContain('Merged-tree regression: PASS')
  expect(body).toContain('human_resolved_verification')
})

it('an issue reference in a Worker summary stays inside a code block', () => {
  const report = reviewReport()
  const mention = ['@', 'name'].join('')
  const summary = `fixes #1 ${mention}`
  const task = report.tasks[0]
  if (task.stage !== 'INTEGRATED') {
    throw new Error('Missing integrated fixture')
  }
  task.summary = summary
  const { body } = render(report)
  expect(body).toContain(`\`\`\`\n${summary}\n\`\`\``)
  const outside = body.replace(/^(`{3,})\n[\s\S]*?\n\1$/gm, '')
  expect(outside).not.toContain('fixes #1')
  expect(outside).not.toContain(mention)
})

it('a long free text is cut with a fixed line and the whole body stays under the cap', () => {
  const report = reviewReport(undefined, (label) => `${label} ${'x'.repeat(2500)}`)
  report.tasks = Array.from({ length: 50 }, (_, index) => ({
    ...report.tasks[0],
    taskId: `task-${index}`
  }))
  const { body } = render(report)
  expect(body.length).toBeLessThan(60000)
  expect(body).not.toContain('x'.repeat(2000))
  expect(body).toContain('[Full text is in the local completion report.]')
  expect(body).toContain('Further Task sections are in the local completion report.')
  expect(body).not.toContain('## Task task-49')
  expect(body).toContain('## How to revert')
  expect(body).toContain(hash)
  report.goal.constraints = Array.from({ length: 100 }, () => 'x'.repeat(3000))
  expect(render(report).body.length).toBeLessThan(60000)
})

it('the same report always gives the same title and body bytes', () => {
  const report = reviewReport()
  const before = JSON.stringify(report)
  expect(render(report)).toEqual(render(report))
  expect(JSON.stringify(report)).toBe(before)
})

it('the body points at the local report by artifact id and sha256', () => {
  expect(render().body).toContain(
    `Full evidence is in the local completion report: ${artifactId} (sha256 ${hash}).`
  )
  expect(render().body.trimEnd().endsWith(`(sha256 ${hash}).`)).toBe(true)
})

it('a cut never leaves half a character behind', () => {
  const report = reviewReport()
  const emoji = String.fromCodePoint(0x1f600)
  const notice = '[Full text is in the local completion report.]'
  const prefix = 'x'.repeat(2000 - notice.length - 2)
  report.goal.objective = `${'x'.repeat(99)}${emoji} title`
  report.goal.constraints = [`${prefix}${emoji}${'y'.repeat(100)}`]
  const { title, body } = render(report)
  expect(title.isWellFormed()).toBe(true)
  expect(title).toBe('x'.repeat(99))
  expect(body.isWellFormed()).toBe(true)
  expect(body).toContain(`${prefix}\n${notice}`)
})
