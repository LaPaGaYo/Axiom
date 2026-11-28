/*
 * Ported from pingdotgg/t3code at 38aaacd480fe4dba82d71fa7fe565cce15a7858f,
 * apps/server/src/vcs/GitVcsDriverCore.test.ts.
 * Copyright (c) 2026 T3 Tools Inc.
 * Used under the MIT License; see NOTICE.md.
 */
import { expect, it } from 'vitest'
import { fetchFailureDetail, isRefLockFailure } from './fetch-failure'

it('classifies each fetch failure of the table without keeping what the remote sent', () => {
  const marker = ['fetch', 'private', 'marker'].join('-')
  const host = ['remote', 'example', 'invalid'].join('.')
  const cases = [
    ['fatal: Authentication failed for', 'authentication'],
    [`git@${host}: Permission denied (publickey).`, 'authentication'],
    ['fatal: could not read Username: terminal prompts disabled', 'authentication'],
    [`fatal: Could not resolve host: ${host}`, 'unreachable'],
    [`ssh: connect to host ${host} port 22: Connection refused`, 'unreachable'],
    ['remote: Repository not found.', 'repository'],
    ['fatal: remote does not appear to be a git repository', 'repository'],
    [
      "error: cannot lock ref 'refs/remotes/origin/main': is at abc but expected def",
      'reference_lock'
    ],
    ["fatal: Unable to create '/repo/.git/FETCH_HEAD.lock': File exists.", 'reference_lock'],
    [
      'error: fetching ref refs/remotes/origin/main failed: incorrect old value provided',
      'reference_lock'
    ],
    [
      'error: fetching ref refs/remotes/origin/main failed: reference already exists',
      'reference_lock'
    ],
    ['fatal: bad object refs/remotes/origin/dev 2', 'local_reference'],
    [
      'remote: Help: authentication failed, connection refused, cannot lock ref\nremote: unrelated service error',
      undefined
    ],
    [
      `fatal: unable to access 'https://${host}/repo.git/': Could not resolve host: ${host}`,
      'unreachable'
    ],
    ['fatal: unexpected remote failure', undefined]
  ] as const
  const user = ['test', 'user'].join('-')
  for (const [sample, expected] of cases) {
    const stderr = `${sample}\nhttps://${user}:${marker}@${host}/private?token=${marker}`
    for (const text of [stderr, `  ${stderr.toUpperCase().replaceAll('\n', '\r\n  ')}  `]) {
      const result = fetchFailureDetail(text)
      expect(result).toBe(expected)
      expect(result ?? '').not.toContain(marker)
      expect(result ?? '').not.toContain(host)
    }
  }
})

it('recognises the lock wordings of old and new git and nothing in a line the remote sent', () => {
  for (const line of [
    "error: cannot lock ref 'refs/remotes/origin/main': is at abc but expected def",
    "fatal: cannot lock ref 'refs/remotes/origin/main': File exists",
    "fatal: Unable to create '/repo/.git/FETCH_HEAD.lock': File exists.",
    'error: fetching ref refs/remotes/origin/main failed: incorrect old value provided',
    'error: fetching ref refs/remotes/origin/main failed: reference already exists'
  ]) {
    expect(isRefLockFailure(`  ${line}\r\n`)).toBe(true)
    expect(fetchFailureDetail(line)).toBe('reference_lock')
    expect(isRefLockFailure(`remote: ${line}`)).toBe(false)
    expect(fetchFailureDetail(`remote: ${line}`)).toBeUndefined()
  }
})
