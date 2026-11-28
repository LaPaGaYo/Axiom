import path from 'node:path'

export type FixtureRemote = { head: string; push: () => string }

export function setupFixtureRemote(
  git: (args: string[]) => string,
  clone: string,
  temp: string,
  mode?: 'keep' | 'private'
): FixtureRemote | undefined {
  if (!mode) {
    git(['-C', clone, 'remote', 'remove', 'origin'])
    return undefined
  }
  if (mode === 'keep') {
    return undefined
  }
  const remote = path.join(temp, 'remote.git')
  const writer = path.join(temp, 'remote-writer')
  git(['clone', '--mirror', clone, remote])
  git(['-C', clone, 'remote', 'set-url', 'origin', remote])
  git(['clone', '--branch', 'main', remote, writer])
  let sequence = 0
  const push = () => {
    git([
      '-C',
      writer,
      '-c',
      'user.name=Remote Fixture',
      '-c',
      'user.email=remote@example.invalid',
      '-c',
      'commit.gpgSign=false',
      'commit',
      '--allow-empty',
      '-m',
      `Remote target commit ${++sequence}`
    ])
    git(['-C', writer, 'push', 'origin', 'refs/heads/main:refs/heads/main'])
    return git(['-C', writer, 'rev-parse', 'refs/heads/main'])
  }
  return { head: push(), push }
}
