import { expect, it } from 'vitest'
import { deliveryPushAnswer } from './delivery-push-answer'

const destination = 'refs/heads/axiom/integration/mission'
const line = (flag: string, summary: string) =>
  `To /temporary/remote.git\n${flag}\tHEAD:${destination}\t${summary}\nDone\n`
const answer = (stdout: unknown, stderr: unknown = '', timedOut = false) =>
  deliveryPushAnswer({ stdout, stderr, timedOut, destination })

it('a new ref a fast-forward and an up to date ref count as pushed', () => {
  for (const [flag, summary] of [
    ['*', '[new branch]'],
    [' ', 'old..new'],
    ['=', '[up to date]']
  ]) {
    expect(answer(line(flag, summary))).toBe('pushed')
  }
  expect(answer(`*\tHEAD:refs/heads/other\t[new branch]\n${line('=', '[up to date]')}`)).toBe(
    'pushed'
  )
})

it('a ref the remote has moved past is a non fast forward', () => {
  for (const summary of ['[rejected] (non-fast-forward)', '[rejected] (fetch first)']) {
    expect(answer(line('!', summary))).toBe('non_fast_forward')
  }
})

it('a ref the remote itself declines is rejected', () => {
  for (const summary of [
    '[remote rejected] (pre-receive hook declined)',
    '[remote rejected] (protected branch)',
    '[rejected] (other reason)'
  ]) {
    expect(answer(line('!', summary))).toBe('rejected')
  }
})

it('a push that printed no ref line is read from its error text', () => {
  expect(answer('', 'fatal: Authentication failed')).toBe('authentication')
  expect(answer('', 'fatal: Could not resolve host: example.invalid')).toBe('unreachable')
  expect(answer('', 'remote: Repository not found.')).toBe('repository')
  expect(answer('', 'fatal: cannot lock ref refs/remotes/origin/topic')).toBe('unknown')
  expect(answer('', 'fatal: bad object refs/remotes/origin/topic')).toBe('unknown')
})

it('a denied permission is told apart from a failed authentication', () => {
  for (const stderr of [
    'remote: Permission to repository denied to user.',
    'ERROR: Permission to repository denied to user.',
    'ERROR: The key you are authenticating with has been marked as read only.'
  ]) {
    expect(answer('', stderr)).toBe('permission')
  }
  expect(answer('', 'fatal: Authentication failed')).toBe('authentication')
  expect(answer('', 'host: Permission denied (publickey).')).toBe('authentication')
  expect(
    answer('', 'remote: Permission to repository denied to user.\nfatal: Authentication failed')
  ).toBe('permission')
})

it('a push that ran out of time is a timeout', () => {
  expect(answer(line('*', '[new branch]'), '', true)).toBe('timeout')
  expect(answer('', 'fatal: Authentication failed', true)).toBe('timeout')
})

it('output it cannot read is unknown and never counts as pushed', () => {
  for (const output of [
    '',
    'Done\n',
    '*\tHEAD:refs/heads/other\t[new branch]',
    line('?', 'unexpected'),
    Buffer.from(line('*', '[new branch]')),
    null,
    {}
  ]) {
    expect(answer(output)).toBe('unknown')
  }
  expect(answer('', Buffer.from('fatal: Authentication failed'))).toBe('unknown')
  expect(answer(line('?', 'unexpected'), 'fatal: Authentication failed')).toBe('unknown')
})
