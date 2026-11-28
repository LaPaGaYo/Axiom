/*
 * Ported from pingdotgg/t3code at 38aaacd480fe4dba82d71fa7fe565cce15a7858f,
 * apps/server/src/vcs/GitVcsDriverCore.ts.
 * Copyright (c) 2026 T3 Tools Inc.
 * Used under the MIT License; see NOTICE.md.
 */

// Fetch stderr can carry credentials; return only fixed classifications.
export function fetchFailureDetail(stderr: string) {
  const lines = stderr.split(/\r?\n/).map((line) => line.trim())
  if (
    lines.some((line) =>
      /^(?:fatal: (?:Authentication failed|could not read (?:Username|Password))\b|\S+: Permission denied \(publickey)/i.test(
        line
      )
    )
  ) {
    return 'authentication'
  }
  if (
    lines.some((line) =>
      /^(?:(?:fatal: |ssh: )?Could not resolve host(?:name)?\b|fatal: unable to access .+: (?:Could not resolve host|Failed to connect)\b|ssh: connect to host \S+ port \d+: (?:Connection timed out|Connection refused|Network is unreachable)\b)/i.test(
        line
      )
    )
  ) {
    return 'unreachable'
  }
  if (
    lines.some((line) =>
      /^(?:remote: Repository not found\.?$|fatal: repository .+ not found$|fatal: .+ does not appear to be a git repository$)/i.test(
        line
      )
    )
  ) {
    return 'repository'
  }
  if (isRefLockFailure(stderr)) {
    return 'reference_lock'
  }
  if (lines.some((line) => /^fatal: bad object refs\//i.test(line))) {
    return 'local_reference'
  }
  return undefined
}

// New Git versions report ref races as fetching-ref failures.
export function isRefLockFailure(stderr: string): boolean {
  return stderr
    .split(/\r?\n/)
    .some((line) =>
      /^(?:(?:error|fatal): cannot lock ref\b|fatal: Unable to create ['"].+\.lock['"]:|error: fetching ref \S+ failed: (?:incorrect old value provided|reference already exists)$)/i.test(
        line.trim()
      )
    )
}
