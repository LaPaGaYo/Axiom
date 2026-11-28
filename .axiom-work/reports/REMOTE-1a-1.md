# REMOTE-1a — Attempt 1

Implementation and permitted local checks are finished; host acceptance remains outstanding. The Node Axiom suite and all 25 required tests pass. The broader sidecar suite has four existing tests blocked by sandbox socket EPERM, listed below; no unrelated fix was attempted. Independent acceptance and host E2E execution belong to the verifier. No commit, merge, delivery, live-remote fetch, or external model service was used.

**Sandbox notes:** The pinned local source at `/Users/henry/Documents/t3code` was readable. The RPC catalog generator ran successfully. `pnpm tc` and `pnpm test` stopped in `build:packages` because tsx could not create its IPC socket (`listen EPERM`); the compiler and test stages were run directly as the brief instructs. Git refused this checkout’s `index.lock`, so new files were registered with intent-to-add in a temporary index/object directory, only for diff/quality/sidecar checks. Those Git environment variables were never passed to a test run. E2E execution is host-only and was not attempted.

## Scope and delivery state

The supplied brief and `.axiom-work/briefs/REMOTE-1a.verify` are the execution-ready specification for M4 / REMOTE-1a. Work remains in the assigned checkout on `axiom/attempt/REMOTE-1a/1`. The tree was clean before work. The PM outcome, non-goals, decisions and verification boundaries were already fixed by the user; the execution sequence was tests → minimal implementation → E2E fixture/docs → checks → this handoff. No extra plan, Decision, schema migration, dependency, or provider path was introduced.

The new start logic selects the exact target branch’s upstream or the origin fallback, always fetches that one branch without tags, requires explicit acknowledgement of local-only commits, and hands a commit id to integration-base creation. Finalization fetches again and evaluates containment against that commit. Local-only paths keep their prior call arguments and persisted shapes. The existing test fixtures isolate the new lookup so their call-count assertions retain their meaning.

No existing `*.test.ts` file was changed. Delivery, renderer, CLI, kernel, mission-controller.ts, control-plane.ts, read models and CompletionReport are unchanged. The launcher owns the commit and the verifier owns independent review/acceptance; this report does not self-promote the Task.

## Files changed

- `.axiom-work/reports/REMOTE-1a-1.md`
- `docs/reference/control-plane.md`
- `docs/reference/orca-mapping.md`
- `src/main/axiom/execution/integration-base-target.test.ts`
- `src/main/axiom/execution/integration-base.ts`
- `src/main/axiom/execution/mission-start-remote.test.ts`
- `src/main/axiom/finalization/finalization-record.ts`
- `src/main/axiom/finalization/finalization-remote.test.ts`
- `src/main/axiom/finalization/finalization-runtime.test-support.ts`
- `src/main/axiom/finalization/mission-finalize.ts`
- `src/main/axiom/integration/fetch-failure.test.ts`
- `src/main/axiom/integration/fetch-failure.ts`
- `src/main/axiom/integration/remote-repository.test-support.ts`
- `src/main/axiom/integration/target-remote-fetch.ts`
- `src/main/axiom/integration/target-remote-start.ts`
- `src/main/axiom/integration/target-remote.test.ts`
- `src/main/axiom/integration/target-remote.ts`
- `src/main/axiom/mission-controller/controller-context.ts`
- `src/main/axiom/rpc-fixture.test-support.ts`
- `src/main/runtime/rpc/methods/axiom/mission.ts`
- `src/shared/axiom-contract/mission-finalization.ts`
- `src/shared/axiom-contract/mission-params.ts`
- `src/shared/axiom-contract/remote-target-contract.test.ts`
- `src/shared/rpc-contract/rpc-params-catalog.generated.ts`
- `tests/e2e/helpers/axiom-fixture-mission.ts`
- `tests/e2e/helpers/axiom-fixture-remote.ts`
- `tests/e2e/mission-integration.spec.ts`
- `tests/e2e/mission-remote-target.spec.ts`

The new production modules are directly under integration/: `target-remote.ts` resolves the counterpart and sanitizes local-read errors; `target-remote-fetch.ts` performs the single-branch fetch and reads its commit; `target-remote-start.ts` implements the start refusals and evidence; `fetch-failure.ts` contains the pure port. New tests contain the 25 required titles exactly once, and the shared disposable-repository support is in `remote-repository.test-support.ts`.

## Changed lines, individually

The tables identify current candidate line numbers and each added/replacement line in the seven required existing files. Deleted forms are described below each table. Formatting is exactly the formatter’s output.

### `src/main/runtime/rpc/methods/axiom/mission.ts`

| Line | Code | Reason |
|---|---|---|
| 2 | ``import { prepareRemoteTarget } from '../../../../axiom/integration/target-remote-start'`` | Import the isolated start preparation. |
| 139 | ``const target = await prepareRemoteTarget({`` | Resolve and fetch after the two existing guards. |
| 140 | ``repoPath: mission.repoPath,`` | Use the same repository path as integration-base creation. |
| 141 | ``targetBranch: mission.targetBranch,`` | Resolve the Mission target, not the checked-out branch. |
| 142 | ``missionId: mission.id,`` | Attribute refusal data to the Mission. |
| 143 | ``acknowledgeLocalAhead: p.acknowledgeLocalAhead`` | Pass the optional explicit acknowledgement. |
| 144 | ``})`` | Close the preparation call. |
| 148 | ``missionId: mission.id,`` | Retain missionId and allow the conditional spread. |
| 149 | ``...(target ? { target: target.head } : {})`` | Pass the fetched commit only when present; otherwise keep exactly three keys. |
| 158 | ``after: { sha: base.sha, ...(target ? { target } : {}) }`` | Keep sha and conditionally attach target evidence. |

Original lines replaced/removed: 141, 150. These are the previous forms of the operations identified above; no unrelated behavior was deleted.
### `src/main/axiom/execution/integration-base.ts`

| Line | Code | Reason |
|---|---|---|
| 11 | ``target?: string`` | Accept an optional commit id or full target ref. |
| 15 | ``const target = input.target ?? `refs/heads/${input.targetBranch}``` | Default to the unchanged local ref. |
| 34 | ``sha = (await gitExecFileAsync(['rev-parse', '--verify', target], options)).stdout.trim()`` | Resolve the selected target; formatter collapses the old wrapping. |
| 40 | ``await gitExecFileAsync(['merge-base', '--is-ancestor', existingSha, target], options)`` | Reuse a base only below the selected target; formatter collapses wrapping. |

Original lines replaced/removed: 32, 33, 34, 40, 41, 42, 43. These are the previous forms of the operations identified above; no unrelated behavior was deleted.
### `src/main/axiom/mission-controller/controller-context.ts`

| Line | Code | Reason |
|---|---|---|
| 31 | ``'target_remote_unavailable',`` | Expose the sanitized fetch failure code through existing RPC error mapping. |
| 32 | ``'target_remote_branch_missing',`` | Expose the configured-upstream disappearance refusal. |
| 33 | ``'target_local_ahead',`` | Expose the acknowledgement-required refusal. |
### `src/shared/axiom-contract/mission-params.ts`

| Line | Code | Reason |
|---|---|---|
| 26 | ``export const MissionStartParams = MissionShowParams.extend({`` | Create a separate schema while retaining MissionShowParams. |
| 27 | ``acknowledgeLocalAhead: z.boolean().optional()`` | Add the optional boolean; omitted remains valid. |
| 28 | ``})`` | Close the independent schema. |

Original lines replaced/removed: 26. These are the previous forms of the operations identified above; no unrelated behavior was deleted.
### `src/shared/axiom-contract/mission-finalization.ts`

| Line | Code | Reason |
|---|---|---|
| 37 | ``targetRef: z.string().min(1).optional(),`` | Accept an optional non-empty targetRef without changing old records. |
### `src/main/axiom/finalization/mission-finalize.ts`

| Line | Code | Reason |
|---|---|---|
| 9 | ``import { resolveTargetRemote } from '../integration/target-remote'`` | Import the mockable counterpart resolver. |
| 10 | ``import { fetchTargetRemote } from '../integration/target-remote-fetch'`` | Reuse the same fetch operation as start. |
| 43 | ``const heads: { targetBranch: string; integrationHead: string; targetRef?: string } = {`` | Permit an optional targetRef in the shared record facts. |
| 44 | ``targetBranch: mission.targetBranch,`` | Keep targetBranch as before. |
| 45 | ``integrationHead`` | Keep integrationHead as before. |
| 46 | ``}`` | Close the facts object; no extra key is initialized. |
| 52 | ``const target = await resolveTargetRemote(cwd, mission.targetBranch)`` | Resolve after the existing integration-head check, using the runtime repository path. |
| 53 | ``let remoteHead: string \| undefined`` | Hold a fetched commit separately from the local fallback. |
| 54 | ``if (target) {`` | Only fetch when a candidate counterpart was found. |
| 55 | ``const fetched = await fetchTargetRemote(cwd, target)`` | Run the common bounded fetch. |
| 56 | ``if (fetched.status === 'failed') {`` | Handle a sanitized fetch failure. |
| 57 | ``throw new Error(`` | Create a fresh error, never reuse the fetch rejection. |
| 58 | ```The remote target could not be fetched during finalization: ${fetched.failure}.``` | Persist only a fixed finalization sentence plus the closed failure word. |
| 59 | ``)`` | Close the fixed error construction. |
| 60 | ``}`` | Close the failure branch. |
| 61 | ``if (fetched.status === 'fetched' \|\| target.configured) {`` | Add evidence for fetched targets or an explicitly configured missing upstream. |
| 62 | ``heads.targetRef = target.ref`` | Record the full remote-tracking ref. |
| 63 | ``}`` | Close the evidence condition. |
| 64 | ``if (fetched.status === 'missing' && target.configured) {`` | Distinguish a missing configured upstream from an absent origin fallback. |
| 65 | ``record({ ...heads, outcome: 'stopped', reason: 'target_branch_not_found' })`` | Record the existing target_branch_not_found stop with targetRef. |
| 66 | ``return 'done' as const`` | End this effect without falling back to a stale ref. |
| 67 | ``}`` | Close the missing-upstream branch. |
| 68 | ``if (fetched.status === 'fetched') {`` | Use only a successfully fetched commit. |
| 69 | ``remoteHead = fetched.head`` | Capture the immutable head. |
| 70 | ``}`` | Close the successful-fetch branch. |
| 71 | ``}`` | Close the remote path. |
| 74 | ``targetHead =`` | Select a target head within the original local-read error handling. |
| 75 | ``remoteHead ??`` | Short-circuit the local read when a remote head exists. |
| 76 | ``(`` | Retain the original local fallback expression. |
| 77 | ``await readIntegrationGit(`` | Retain the original read helper. |
| 78 | ``cwd,`` | Retain the original cwd. |
| 79 | ``['rev-parse', '--verify', '--quiet', `refs/heads/${mission.targetBranch}^{commit}`],`` | Retain the exact original local-read arguments. |
| 80 | ``true`` | Retain allowParentRepository=true. |
| 81 | ``)`` | Close the unchanged local-read call. |
| 82 | ``).trim()`` | Trim the original local read as before. |

Original lines replaced/removed: 41, 49, 50, 51, 52, 53, 54, 55. These are the previous forms of the operations identified above; no unrelated behavior was deleted.
### `src/main/axiom/finalization/finalization-record.ts`

| Line | Code | Reason |
|---|---|---|
| 36 | ``...(outcome.targetRef ? { targetRef: outcome.targetRef } : {}),`` | Preserve targetRef when a ready record is rewritten after an integration-head race. |

## Exact Git arguments and error handling

For all new reads, `cwd` is the repository path and the call is `readIntegrationGit(cwd, args, true)` (the existing helper supplies the 30-second read timeout). The argument lists are:

1. Counterpart lookup: `['for-each-ref', '--format=%(refname)|%(upstream)|%(upstream:remotename)|%(upstream:remoteref)', 'refs/heads/<B>']`. Only the exact first field is accepted; descendant branches are ignored.
2. Only when the exact local branch exists and git shows no upstream: `['remote']`. Only an exact `origin` line qualifies.
3. After a successful fetch only: `['rev-parse', '--verify', '<tracking ref>^{commit}']`. Its output is checked with GitObjectIdSchema. A missing fetch result never reads the stale tracking ref.
4. Start divergence: `['rev-list', '--left-right', '--count', 'refs/heads/<B>...<fetched commit>']`, parsed by the kernel helper. The immutable fetched commit is used here as well.

The exact fetch argument list is:

```text
['-c', 'core.hooksPath=<temporary empty hooks directory>',
 '-c', 'maintenance.auto=false',
 '-c', 'maintenance.commit-graph.auto=0',
 '-c', 'gc.auto=0',
 'fetch', '--no-tags', '--', '<remote name>',
 '+refs/heads/<remote branch>:<tracking ref>']
```

The first pair is supplied by `withHooklessGit`, configured with `{ timeout: 60_000, confine: false }`. The next six arguments come from GIT_FETCH_SKIP_AUTO_MAINTENANCE_CONFIG_ARGS. The command uses gitExecFileAsync inside retryOnGitLockContention. The kernel’s non-interactive behavior is reused. No cache, other refspec, prune, tag fetch, push, or extra force option is added. Lock contention uses only the kernel’s existing retry policy.

Integration-base reads retain `gitOptionsForWorktree(repoPath)` and become `['rev-parse', '--verify', target]` and `['merge-base', '--is-ancestor', existingSha, target]`, where `target` is the supplied commit/full ref or exactly `refs/heads/<B>` by default. The original integration-ref lookup, branch creation on a SHA, error codes and sentences are unchanged. This file has no fetch/push/pull.

Finalization retains the original local fallback `['rev-parse', '--verify', '--quiet', 'refs/heads/<B>^{commit}']` and containment `['merge-base', '--is-ancestor', targetHead, integrationHead]`. Only targetHead’s source changes when fetched. Its integration-head check remains first. No new stop reason, retry schedule, read model or completion-report field was introduced.

All start refusals are MissionControllerError instances; their data is:

| Code | Data | Fixed reason |
|---|---|---|
| target_remote_unavailable | `{ missionId, remote, branch, failure, reason }` | The remote target could not be fetched; check remote access and retry. |
| target_remote_branch_missing | `{ missionId, remote, branch, reason }` | The configured upstream branch no longer exists on the remote; restore it or correct the upstream and retry. |
| target_local_ahead | `{ missionId, remote, branch, ahead, behind, reason }` | The local target branch has commits absent from the remote; acknowledge their exclusion to start. |

`failure` is restricted to authentication, unreachable, repository, timeout, reference_lock, local_reference, unknown. Timeout uses GitCommandTimeoutError; other non-missing failures inspect only stderr for classification. The caught fetch rejection is not thrown, wrapped, attached as cause, logged or audited. The kernel’s missing-ref predicate only examines it. Local-read/count/commit-validation errors become OrchestrationError(integration_base_unavailable) with `Cannot read the Mission target; check the local repository and retry.`

Finalization fetch failure creates a new Error with `The remote target could not be fetched during finalization: <failure>.` The existing outbox exhausts its three attempts into finalization_unavailable, and the next scheduler round requests another effect. The early integration-head refusal stays unchanged. Every subsequent record based on a fetched or configured missing counterpart carries targetRef, including a ready record rewritten by recordFinalization. An absent origin fallback leaves no targetRef.

The base audit remains `{ sha }` without a counterpart; with one it is `{ sha, target: { ref, remote, branch, head, ahead, behind, acknowledgedLocalAhead? } }`. acknowledgedLocalAhead appears only when ahead is positive and the caller supplied true. No refusal writes a base event or leaves PLANNED. The fetch itself may update its tracking ref and normal Git fetch metadata; local target heads are not written.

## Port provenance and adaptation

Both ported files begin with these headers, respectively:

```text
/*
 * Ported from pingdotgg/t3code at 38aaacd480fe4dba82d71fa7fe565cce15a7858f,
 * apps/server/src/vcs/GitVcsDriverCore.ts.
 * Copyright (c) 2026 T3 Tools Inc.
 * Used under the MIT License; see NOTICE.md.
 */
```

```text
/*
 * Ported from pingdotgg/t3code at 38aaacd480fe4dba82d71fa7fe565cce15a7858f,
 * apps/server/src/vcs/GitVcsDriverCore.test.ts.
 * Copyright (c) 2026 T3 Tools Inc.
 * Used under the MIT License; see NOTICE.md.
 */
```

The source functions’ regular expressions, line trimming, case-insensitivity and precedence were kept. Exported fetchFailureDetail returns closed diagnosis words instead of source sentences; isRefLockFailure remains a pure boolean function. Repository formatting removes semicolons and uses single quotes. There is no Effect or added dependency. The source table’s 15 cases were ported to one Vitest loop; the lock test covers the old and new wordings and rejects remote-prefixed chatter. The marker, username and host are assembled at runtime and planted into remote-output samples; assertions confirm the result contains none of that output. Additional fetch tests cover timeout, unknown failure, all exported failure classes and lock retry. NOTICE.md already contains the notice and was not changed.

The kernel fetch controller is deliberately not used: it can skip a fetch for 30 seconds, collapses failure detail and lacks the option separator before the remote name. The kernel upstream resolver is deliberately not used: it resolves only the current branch via an existing tracking ref and substitutes an origin branch of the current name. The rest of the listed kernel helpers are called as-is.

## Verification commands and results

Toolchain: Git 2.54.0 (Apple Git-157), Node 24.21.0, pnpm 12.14.0, Vitest 5.0.5, oxfmt 0.73.0, oxlint 1.88.0. Tests use temporary local repositories only; the test Git runner restricts protocol to file. Git 2.25 was not executed; product arguments stay within the required baseline.

Logs are under `/tmp/axiom-remote1a-checks.lr1kj5/` on this machine. Compiler/test commands below select `/Users/henry/.nvm/versions/node/v24.21.0/bin` on PATH. The default shell’s Node 20.20.0 initially failed the database-test pool’s `--no-experimental-webstorage` option before running those files; rerunning with Node 24 resolved that environment issue.

- Test-first contract/base run: `node config/scripts/run-vitest.mjs run --config config/vitest.config.ts src/shared/axiom-contract/remote-target-contract.test.ts src/main/axiom/execution/integration-base-target.test.ts` — all three tests failed at the intended assertions before implementation.
- Test-first start/finalization run under Node 24 — start titles 12–16 failed at assertions with the original handler; title 17 passed. The new finalization scenarios caught the old local-only behavior. One new test fixture initially pointed remote HEAD at an absent branch before deleting main; it was corrected to create that alternate branch first. No existing test was edited.
- Focused candidate run: `node config/scripts/run-vitest.mjs run --config config/vitest.config.ts src/main/axiom/execution/mission-start-remote.test.ts src/main/axiom/finalization/finalization-remote.test.ts src/main/axiom/integration/target-remote.test.ts src/main/axiom/integration/fetch-failure.test.ts src/main/axiom/execution/integration-base-target.test.ts src/shared/axiom-contract/remote-target-contract.test.ts` — 25/25 passed before the final additional fetch assertions; full final-suite results below include those assertions.
- Main-handler substitution: the same six files with only `mission.ts` temporarily replaced by `git show main:src/main/runtime/rpc/methods/axiom/mission.ts` — exactly 5 failed / 20 passed; each failure was an AssertionError for titles 12–16. Candidate bytes were restored in a finally block. Log: main-handler-regression-final.log. An initial extended test assertion incorrectly inspected an absent env object; it was corrected to inspect an empty object when env is omitted, then this check passed its expected result.
- `node_modules/.bin/oxfmt --write <all 24 changed/written TypeScript files except the generated catalog>` — passed, and formatter output retained. The extended fetch test was formatted again after its additional assertions. `oxlint --fix` on only these files added required braces; no rule was disabled.
- `node config/scripts/generate-rpc-params-catalog.mjs` and the same with `--check` — passed. The generated start entry now uses MissionStartParams; the import is generated, not edited by hand.
- `pnpm tc` — blocked at build:packages by tsx socket EPERM; direct compiler stage used instead, without debugging the wrapper.
- `pnpm test src/main/axiom/integration/target-remote.test.ts` — same wrapper limitation; direct stage used instead.
- `node config/scripts/run-e2e-typecheck.mjs` — exit 1 with existing diagnostics; no changed file has a diagnostic. Under tests/ there are 221 errors against baseline 222, with zero growth per file. `node config/scripts/check-e2e-typecheck-ratchet.mjs` exits 1 solely because untouched tests/e2e/relay-region-correction.unit.test.ts is now 0 against baseline 1. An explicit read-only comparison using countTestTypeErrors, parseCountBaseline and diffCounts confirmed grown=[] and that single shrink. Baseline/config are out of scope and were left unchanged. This meets the brief’s at-or-under requirement, not a zero-error claim.
- Electron Mission specs — not run, as explicitly required for this sandbox. Read the finalization spec and Mission helper line by line; the new spec follows their two Tasks, Worker hold/release, dependent scenario, polling and hidden-app fixture. The first callback expectation compares the integration head to the remote’s extra commit; it fails at that expectation with the original handler. Host execution and the built-app substitution check remain with the verifier.

Final gate results:

| Command | Result |
|---|---|
| `node config/scripts/run-typecheck-projects-in-parallel.mjs` (three separate runs) | All three exit 0; node, CLI, config and web projects report no type errors. Logs tc-1.log, tc-2.log, tc-3.log. |
| `pnpm lint` | Exit 0 after fixing new brace findings; existing docs-site warnings remain warnings. Log lint-final.log. |
| `pnpm run check:code-quality:changed` | Exit 0 on the restored candidate with temporary Git index; zero new findings in all categories across 25 changed TypeScript files. Log quality-verified.log. |
| `pnpm run verify:rpc-params-catalog` | Exit 0. Log catalog-verified.log. |
| `bash .axiom-work/scripts/ci-axiom-unit.sh` | Exit 0, 384 files passed; 2,929 tests passed / 1 existing skip. No new test skipped. Log node-axiom.log. |
| Direct Bun runner with all REMOTE-1a.verify targets (exact command below) | Exit 1: 627 files passed / 2 failed / 1 skipped; 5,200 tests passed / 4 failed / 7 existing skips. All failures are the existing Unix-socket tests below; all 25 required new tests pass. Log bun-sidecar.log. |
| Full `extra:` assertions from `.axiom-work/briefs/REMOTE-1a.verify`, executed by `bash -e -c` with the temporary Git index | Exit 0, including scope, forbidden text, line limits, titles, headers, docs, catalog and earlier-Task pins. Log sidecar.log. |
| `python3 -I .axiom-work/scripts/union-sidecar-check.py "$PWD"` (inside that extra stage) | `retired 28`; `ran 3214 skipped 917 failed 0 unique 4159`. |
| `git diff main --check` (temporary index) | Exit 0; no whitespace defects. |
| `git diff main --name-only --diff-filter=M -- 'src/**/*.test.ts' 'tests/**/*.test.ts'` | Empty: no existing unit test changed. |

Exact full sidecar test command (no temporary Git variables):

```sh
node config/scripts/run-vitest.mjs run --config config/vitest.config.ts src/main/axiom src/shared/axiom-contract src/shared/rpc-contract src/main/runtime/rpc/methods/axiom src/main/runtime/rpc/methods/orchestration src/main/runtime/rpc/dispatcher-axiom-caller-authority.test.ts src/main/runtime/rpc/dispatcher-axiom-session-coverage.test.ts src/main/runtime/rpc/dispatcher-axiom-terminal-authority.test.ts src/main/runtime/orchestration src/cli/handlers/axiom src/cli/axiom-verification.test.ts src/renderer/src/components/missions src/renderer/src/lib/axiom-client.test.ts src/renderer/src/lib/axiom-client-policy.test.ts src/renderer/src/i18n
```

The four blocked existing tests are:

- `src/main/runtime/orchestration-message-delivery-identity.test.ts:476`, `keeps the built CLI count and Delivery output aligned with isolated SQLite state`.
- `src/main/runtime/orchestration-cli-subprocess.test.ts:90`, `emits newline-flushed JSON keepalives to stderr while waiting`.
- `src/main/runtime/orchestration-cli-subprocess.test.ts:236`, `validates reset scopes against an isolated runtime through the built CLI`.
- `src/main/runtime/orchestration-cli-subprocess.test.ts:358`, `creates a late dependent as ready through the built CLI and runtime`.

Every failure is `listen EPERM` from `UnixSocketTransport.start` at `src/main/runtime/rpc/unix-socket-transport.ts:67`; none is a counterpart-lookup fixture failure. Per the brief, that verification part stops here with these failures reported. The kernel/tests were not edited, the socket restriction was not bypassed, and the failing stage is not claimed green. The verifier must run those tests on the host together with every Mission E2E spec and the built-app substitution check.

Temporary Git environment, used only for intent-to-add and diff/quality/sidecar commands:

```text
GIT_INDEX_FILE=/tmp/axiom-remote1a-checks.lr1kj5/index
GIT_OBJECT_DIRECTORY=/tmp/axiom-remote1a-checks.lr1kj5/objects
GIT_ALTERNATE_OBJECT_DIRECTORIES=/Users/henry/Documents/Axiom/.git/objects
```

The temporary index was populated with `git read-tree HEAD`, then `git add --intent-to-add -- <14 new files>`. The real index remains untouched. No test inherited these variables.

Final diff sizes (+added/-removed) for the constrained existing files are: mission.ts +10/-2; integration-base.ts +4/-7; controller-context.ts +3/-0; mission-params.ts +3/-1; mission-finalization.ts +1/-0; mission-finalize.ts +35/-8; finalization-record.ts +1/-0; both existing test-support files combined +4/-0; mission-integration.spec.ts +1/-0; axiom-fixture-mission.ts +5/-0 and 297 total lines. New target-remote production modules total 200 lines, fetch-failure.ts 56, remote-repository support 57, E2E remote helper 43, E2E spec 116. Reference changes: control-plane.md +37/-3, orca-mapping.md +1/-1. All are within their limits.


## Review and limits

The code was self-reviewed against every deliverable, the raw-fetch-output boundary, no-local-write paths, missing/fallback distinctions, immutable commit handover, local-only exact object shapes, targetRef rewriting, no interim fetch, Git argument allowlist and scope/line limits. Independent review is intentionally the verifier’s; no other model CLI or service was called.

All specified known limits are documented in the new reference section: unreachable origin blocks even an unpushed branch; only origin is tried without upstream; remote-only targets are unsupported; planning still reads the local branch; each FINALIZING round fetches again; a hung fetch costs up to a minute per attempt (with the kernel lock retry policy also retained); the page exposes only finalization_unavailable and cannot yet send acknowledgeLocalAhead; old builds reject targetRef records; remote text mimicking Git’s missing-branch wording is treated as missing. Delivery stays stopped on any configured remote. No alignment merge is performed.

Brief discrepancies/clarifications: the installed Git is 2.54.0 rather than the verifier’s 2.43; only the baseline-compatible arguments were used. The E2E ratchet is a per-file diagnostic baseline, and its checker also rejects a shrink until pruned; the compiler stage is below that baseline but cannot truthfully be called clean. A successful fetch whose tracking-ref read or commit validation fails is treated as a local read failure (fixed integration_base_unavailable), following deliverable 6; a fetch rejection itself always returns the closed fetched/missing/failed outcome. No additional authorization or broader behavior was needed.
