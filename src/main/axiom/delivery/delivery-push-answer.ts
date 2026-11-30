import { fetchFailureDetail } from '../integration/fetch-failure'

export function deliveryPushAnswer(input: {
  stdout: unknown
  stderr: unknown
  timedOut: boolean
  destination: string
}) {
  if (input.timedOut) {
    return 'timeout'
  }
  const stdout = typeof input.stdout === 'string' ? input.stdout : ''
  const stderr = typeof input.stderr === 'string' ? input.stderr : ''
  const ref = stdout
    .split(/\r?\n/)
    .map((line) => line.split('\t'))
    .find((fields) => fields.length === 3 && fields[1].endsWith(`:${input.destination}`))
  if (ref) {
    const [flag, , summary] = ref
    if (['*', '=', ' '].includes(flag)) {
      return 'pushed'
    }
    if (flag === '!') {
      return /^\[rejected\] \((?:non-fast-forward|fetch first)\)/.test(summary)
        ? 'non_fast_forward'
        : 'rejected'
    }
    return 'unknown'
  }
  if (
    stderr
      .split(/\r?\n/)
      .some((line) =>
        /^(?:(?:remote:|ERROR:) Permission to .+ denied to .+\.|ERROR: The key you are authenticating with has been marked as read only\.)$/.test(
          line.trim()
        )
      )
  ) {
    return 'permission'
  }
  const failure = fetchFailureDetail(stderr)
  return failure === 'authentication' || failure === 'unreachable' || failure === 'repository'
    ? failure
    : 'unknown'
}

export type PushFailure = Exclude<ReturnType<typeof deliveryPushAnswer>, 'pushed'>
