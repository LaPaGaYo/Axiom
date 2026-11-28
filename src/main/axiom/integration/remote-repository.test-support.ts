import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { gitExecFileAsync } from '../../git/runner'

export async function remoteGit(cwd: string, ...args: string[]) {
  return (
    await gitExecFileAsync(args, {
      cwd,
      timeout: 30_000,
      env: { ...process.env, GIT_ALLOW_PROTOCOL: 'file', GIT_TERMINAL_PROMPT: '0' }
    })
  ).stdout.trim()
}

export async function remoteRepository() {
  const root = await mkdtemp(path.join(tmpdir(), 'axiom-remote-target-'))
  const source = path.join(root, 'source')
  const remote = path.join(root, 'remote.git')
  const repo = path.join(root, 'local')
  const cleanup = () => rm(root, { recursive: true, force: true })
  try {
    await mkdir(source)
    await remoteGit(source, 'init')
    await remoteGit(source, 'checkout', '-b', 'main')
    await remoteGit(source, 'config', 'user.name', 'Remote Fixture')
    await remoteGit(source, 'config', 'user.email', 'fixture@example.invalid')
    await remoteGit(source, 'config', 'commit.gpgSign', 'false')
    await remoteGit(source, 'commit', '--allow-empty', '-m', 'Initial fixture')
    const initial = await remoteGit(source, 'rev-parse', 'refs/heads/main')
    await remoteGit(root, 'clone', '--mirror', source, remote)
    await remoteGit(root, 'clone', '--branch', 'main', remote, repo)
    await remoteGit(repo, 'config', 'user.name', 'Local Fixture')
    await remoteGit(repo, 'config', 'user.email', 'fixture@example.invalid')
    await remoteGit(repo, 'config', 'commit.gpgSign', 'false')
    let sequence = 0
    return {
      root,
      source,
      remote,
      repo,
      initial,
      cleanup,
      git: (...args: string[]) => remoteGit(repo, ...args),
      remoteGit: (...args: string[]) => remoteGit(remote, ...args),
      advanceRemote: async (branch = 'main') => {
        await remoteGit(source, 'checkout', branch)
        await remoteGit(source, 'commit', '--allow-empty', '-m', `Remote commit ${++sequence}`)
        await remoteGit(source, 'push', remote, `refs/heads/${branch}:refs/heads/${branch}`)
        return remoteGit(source, 'rev-parse', `refs/heads/${branch}`)
      }
    }
  } catch (error) {
    await cleanup()
    throw error
  }
}
