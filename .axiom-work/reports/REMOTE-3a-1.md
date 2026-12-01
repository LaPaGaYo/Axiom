# REMOTE-3a — Attempt 1

Delivery state: implemented in the assigned branch, ready for the launcher and independent verifier with the sandbox limitations below. The launcher owns the commit, and the verifier owns independent acceptance and host e2e. No platform request or checkout remote operation was performed.

## Scope and execution

The supplied planner brief is the execution plan for the M4 REMOTE-3a unit, following REMOTE-2b. Its accepted design, non-goals, file allowlist and verification path were retained. Work is confined to the main process, focused tests, two reference documents and this report. REMOTE-3b owns completion after a merge; M4-11b owns renderer changes. No new Decision or scope expansion was needed.

Base: `main` and attempt HEAD were both `9bb26512511a1e7b8a6c25f7c70bb5be72cbd65e`. The initial tree was clean. No other model CLI, service or subagent was used. New files were registered with `git add --intent-to-add`; it succeeded, so no temporary Git index or object directory was needed.

## Built

- `delivery/review-observation.ts`: the two event constants, shared closed schemas, observation result type. No value dependency on the existing writer, review step or delivery entry point.
- `delivery/review-read.ts`: `readDeliveryReview(runtime, write, input)`, returning only `Promise<void>`.
- `delivery/review-write.ts`: exposes the recorded review identity through the existing method and writes changed observations inside the existing controller transaction.
- `delivery/mission-deliver.ts`: the already-opened retry branch reads once; the not-yet-opened branch still only opens. Responses and the other delivery paths are unchanged.
- `scheduler/review-sweep.ts` and `control-plane-boot.ts`: waiting-review sweep on the existing tick, with a startup-local pacing map.
- `read-models/awaiting-merge.ts`: closed-list observation parsing and pending summary text. The original waiting reason, since and cancellation action are retained.
- Four new test files and only the specified replacement test in `mission-deliver-review.test.ts`. Reference documentation has the new subsection, corrected opening/retry statements, and one added deliver clause in the mapping row.

All paths above are under `src/main/axiom` unless otherwise stated. No renderer, kernel, RPC contract, database, controller, status, Approval transition or platform mutation was added.

## Read ordering and outcomes

1. Call `recordReview(input)` without a result. A refusal, unopened record or missing positive number ends the read without sign-in, adapter lookup or audit. A thrown initial write is also swallowed.
2. Resolve the local repository through `integrationRepository`. Resolve/authentication/adapter/validation exceptions after eligibility become only `unreadable`; their thrown value is neither captured nor forwarded.
3. Ask `isProviderAuthenticated` for the recorded provider, repository and `local`. False produces `mission.review_unreadable` with `not_signed_in` and `reviewCopy(provider).authInstruction`; no adapter is called.
4. Call the recorded adapter's `getReviewForBranch` with the short integration branch and recorded `linkedReviewNumber`. The by-number method is never used: it conflates failures with absence on four adapters.
5. Null or a different number produces `gone` with no other review fields. A matching number accepts only open/draft/closed/merged. Optional checks, review decision, mergeability and GitObjectIdSchema head are retained only when valid; unknown state produces `unreadable`.
6. Submit only that closed result through `recordReviewResult`; a write refused after a concurrent Mission change cannot reject the read or alter the delivery answer.

The observed row contains approvalId, provider, number, state, optional checks/reviewDecision/mergeable/headSha, and via. The unreadable row contains approvalId, provider, number, reason, optional fixed sign-in remedy, and via. Both use actor MissionController, the Mission object and before=null. Platform title/address/login/message/diagnostic and other unselected fields are not copied. No caught value is logged, persisted, returned or rethrown.

## Transaction and pacing

The existing `review_write` transaction first rechecks AWAITING_MERGE, the latest matching CONSUMED/pushed delivery Approval, and the ready report hash. The latest opened/unavailable row must be this Approval's opened row, with a supported provider and a positive number matching the submitted observation. The latest observed/unreadable row is then compared against the incoming event and after data. `via` is removed from comparison and undefined fields are omitted as they are in persisted JSON; deep equality is independent of field order. An identical observation writes nothing. Opened/unavailable writes keep their previous gate. This is durable deduplication, including across restarts; pacing alone is process-local.

The boot-created map is handed to the sweep. Every 60-second tick lists AWAITING_MERGE, drops ids absent from that set, and starts eligible reads with the latest delivery Approval and via=sweep. `REVIEW_READ_INTERVAL_MS = 5 * 60_000`; a timestamp is saved before starting the non-awaited read. Missing Approval means no read. The existing e2e hold is checked first. Each read rejection gets one fixed warning with missionId; listing failure gets one fixed warning without diagnostic data. No waiting Missions means no warning and no Scheduler call. A fresh map permits reading on the first tick after restart. Delivering again bypasses this pacing and retains the delivery lock; tick reads do not take that lock and can overlap.

## Pending sentences

The push sentence is unchanged. Observation identity must match the consumed Approval and the opened number; malformed or mismatched latest observations leave the original opened sentence. Labels, number, address and verification note come only from the opened row; GitLab uses “merge request”. The optional note is ` (on a hosting platform Axiom has not verified)`.

| Observation | Text after the push sentence |
|---|---|
| open | ` A pull request #<n> is open at <url>.` |
| draft | ` A pull request #<n> is a draft at <url>.` |
| pending checks | ` Its checks are still running.` |
| successful checks | ` Its checks passed.` |
| failed checks | ` Its checks failed.` |
| APPROVED | ` It is approved.` |
| CHANGES_REQUESTED | ` A reviewer requested changes.` |
| REVIEW_REQUIRED | ` A review is still required.` |
| CONFLICTING | ` It conflicts with the target branch.` |
| any failed checks, requested changes or conflict | Once, at the end: ` Resolve this on the hosting platform, or cancel the Mission.` |
| closed | ` The pull request #<n> at <url> was closed without being merged. Reopen it on the hosting platform, or cancel the Mission.` |
| merged | ` The pull request #<n> at <url> is merged.` |
| gone | ` The pull request #<n> is no longer what the hosting platform shows for this branch. Check the branch there, or cancel the Mission.` |
| unreadable | The opened sentence, then ` Its state could not be read (<reason>).`, then a space, remedy and full stop only if the remedy matches `^[A-Za-z0-9 _>-]{1,80}$`. |

Open/draft details are ordered checks, review decision, conflict, remedy. Neutral or missing checks and non-conflicting mergeability have no sentence. Closed/merged replace the opened sentence. Gone has no address or verification note. Rows without an address omit the address fragment and put the verification note immediately after the number; with an address the note immediately follows that address.

## Limits and handoff

Only GitHub on github.com is verified in 0.1; tests use fake providers and do not contact a platform. Reads require a recorded opened review number; Missions without one remain outside this Task. Readback is paced, with manual deliver-again as the immediate path. Only GitHub supplies reviewDecision. Paused and blocked Missions are not read until waiting again. Overlapping reads are settled by the writer transaction, without a delivery lock on the tick.

For a conflicting GitHub review, the reused kernel may refresh the base remote-tracking ref inside its read; this Task adds no direct fetch. A missing GitLab MR is unreadable, not gone. Bitbucket, Azure DevOps and Gitea may return a different review of the same branch, which becomes gone. Low GitHub rate-limit budget becomes unreadable. A merged review still leaves the Mission AWAITING_MERGE; REMOTE-3b owns completion. Closed reviews require a person to reopen or cancel; Axiom opens no second review. Nothing is written to the platform, no Agent is awakened and no automatic repair or browser action occurs.

The known stale ARCHITECTURE status note is intentionally untouched, as instructed; the planner updates it during integration. Host wrappers, independent verification, immutable-candidate settlement and every Mission e2e spec remain the verifier/launcher's responsibility.

## Required red check

The four changed product files (`review-write.ts`, `mission-deliver.ts`, `control-plane-boot.ts`, `awaiting-merge.ts`) were backed up, overwritten using `git show main:<path>`, and restored in a `finally` block. Byte hashes confirmed that all four candidate files were restored exactly. The new product/test files stayed present. Both runners executed all five specified test files against that temporary main overlay with JSON reports.

Both Bun and Node returned **15 failed / 13 passed**, exactly the 15 required red titles, nine specified controls and four unchanged tests. Every failure contains AssertionError; there were no loading errors, TypeErrors or timeouts. The initial test-first run also exposed the missing integration behavior before editing the four product files. A fixture error during development (reused synthetic session id) was corrected in the new sweep test by using the normal controller id generator; it is absent from the final red check.

| Failing title under main | Assertion failure |
|---|---|
| every tick lists the Missions that wait to be merged and boot lists none | Expected one AWAITING_MERGE listing after the first tick; observed zero. |
| an open review shows its checks and its review decision | Expected the observed summary; main returned only the original open-review sentence. |
| failed checks a requested change and a conflict say what a person can do | Expected the observed summary; main returned only the original open-review sentence. |
| a draft a closed and a merged review are named as such | Expected the observed summary; main returned only the original open-review sentence. |
| a review the platform no longer has says so | Expected the observed summary; main returned only the original open-review sentence. |
| an unreadable review shows the word and the instruction | Expected the observed summary; main returned only the original open-review sentence. |
| an opened review is read by its branch and its recorded number | Expected one branch adapter read; observed zero. |
| an open review records its state its checks and its review decision | Expected one observed/unreadable audit row; observed zero. |
| a read that finds nothing new writes no second row | Expected one observed/unreadable audit row; observed zero. |
| a changed state writes one more row | Expected three observation rows after state changes; observed zero. |
| a provider without a sign-in is not asked and the instruction is recorded | Expected one observed/unreadable audit row; observed zero. |
| a read that throws records unreadable and nothing the provider said | Expected one observed/unreadable audit row; observed zero. |
| no answer and an answer with another number record that the review is gone | Expected one observed/unreadable audit row; observed zero. |
| a value outside the closed lists is left out of the row | Expected one observed/unreadable audit row; observed zero. |
| asking again after an opened review reads it once and opens nothing | Expected one branch adapter read; observed zero. |

The nine passing controls were:

- a Mission that stopped waiting gets no row
- a Mission without an opened review is not read
- a malformed observation row keeps the sentence of the opened review
- a read that fails leaves one warning and the next Mission is still read
- an observation of another approval or another number changes nothing
- the review sweep is held under e2e unless a spec asks
- the review sweep is silent when no Mission waits to be merged
- the review sweep reads a Mission again only after five minutes
- the review sweep reads each Mission that waits to be merged with its latest approval

Evidence: `/tmp/remote3a-red-check.log`, `/tmp/remote3a-red-bun.json`, `/tmp/remote3a-red-node.json`; their companion `.log` files record the runner output.

## Verification record

Toolchain: Node 24.21.0, pnpm 12.14.0, Bun 1.4.3, Vitest 5.0.5, oxfmt 0.73.0, Apple Git 2.54.0. Commands used the installed Node 24 directory on PATH; the default shell initially selected Node 20. Nothing was installed, rebuilt, copied or linked into node_modules. No Git index/object override was passed to tests.

`FOCUSED` below means these five paths: `src/main/axiom/delivery/review-read.test.ts`, `src/main/axiom/delivery/mission-deliver-review.test.ts`, `src/main/axiom/scheduler/review-sweep.test.ts`, `src/main/axiom/control-plane-boot-review-sweep.test.ts`, `src/main/axiom/read-models/awaiting-merge-observed.test.ts`. `TARGETS` means exactly the whitespace-split targets line of `.axiom-work/briefs/REMOTE-3a.verify`, passed as separate arguments.

| Command / check | Result |
|---|---|
| `pnpm test <initial three focused files>` | Blocked before tests: build:packages → tsx local socket `listen EPERM`. Used the explicitly permitted direct runner; did not debug the wrapper. |
| `node config/scripts/run-vitest.mjs run --config config/vitest.config.ts FOCUSED` | PASS, 28/28, including the four unchanged tests. |
| Both runners with the four-file main overlay, FOCUSED, JSON reporter | Required red result: 15 assertion failures, 13 passes under each runner; all nine controls pass. Restored the four files byte-for-byte. |
| `pnpm tc` | Blocked in the same package-build/tsx socket stage; used the direct compiler stage. |
| `node config/scripts/run-typecheck-projects-in-parallel.mjs` | PASS on the restored candidate: node, web, CLI and process-host test compiler projects. |
| `pnpm exec oxfmt <all 12 written/changed TypeScript paths>` | PASS; formatter output retained. No Markdown or JSON formatting. |
| `pnpm run check:code-quality:changed` | PASS: zero findings in all seven categories across 12 changed TypeScript files. |
| `git diff --check` | PASS. |
| `node config/scripts/run-vitest.mjs run --config config/vitest.config.ts TARGETS` | Final Bun run: 651 files / 5,361 tests passed; two files / four tests failed on sandbox Unix-socket EPERM; one file / seven pre-existing tests skipped. Exit 1. |
| `pnpm lint` | PASS, including all chained gates. Five existing docs-site warnings were reported by the first oxlint stage; no new finding. |
| Every `extra:` assertion from `.axiom-work/briefs/REMOTE-3a.verify` | PASS, 108 checks, failed 0. |
| `python3 -I .axiom-work/scripts/union-sidecar-check.py "$PWD"` (inside the sidecar) | PASS: retired 32; ran 3615, skipped 1107, failed 0, unique 4754. |
| `python3 .axiom-work/scripts/upstream3-seam-check.py` (inside the sidecar) | PASS: 137 touchpoints from main, 0 dropped. |

The final Node call was `node node_modules/vitest/vitest.mjs run --config config/vitest.config.ts TARGETS`. It also returned 651 files / 5,361 tests passed, two files / four tests failed, and one file / seven tests skipped (exit 1). All five task files passed on the candidate under both runners, including all 24 specified titles and the four untouched delivery tests. CI's separate Axiom step (`bash .axiom-work/scripts/ci-axiom-unit.sh`) passed under Node: 407 files, 3,075 tests passed and one pre-existing skip, exit 0. It uses the exact command extracted from `.github/workflows/axiom-ci.yml` and checks the existing native runtime without rebuilding.

The final diff uses 142 lines across the three new product files. Existing-file added/removed counts are review-write 49/2, mission-deliver 10/9, boot 9/0, awaiting-merge 95/0, the one replaced test 16/12, control-plane.md 28/4 and orca-mapping.md 1/1. All caps pass.

Bun's four environment failures are unchanged tests in:

- `src/main/runtime/orchestration-message-delivery-identity.test.ts`: `keeps the built CLI count and Delivery output aligned with isolated SQLite state`.
- `src/main/runtime/orchestration-cli-subprocess.test.ts`: `emits newline-flushed JSON keepalives to stderr while waiting`, `validates reset scopes against an isolated runtime through the built CLI`, and `creates a late dependent as ready through the built CLI and runtime`.

All four fail under Bun while the existing UnixSocketTransport tries to listen in the OS temporary directory. Under Node the keepalive test timed out at 30 seconds; the remaining three failures explicitly report the same listen EPERM. The keepalive test reports listen EPERM under Bun. No claim is made that the broad suites passed; these unchanged tests require the host rerun and were left untouched as instructed. The seven broad-run skips are pre-existing; no skip was added.

## Differences and delivery state

No functional scope deviation from the brief. The writer-gate sentence in the REMOTE-2b documentation was also qualified to distinguish opening results from observation results, so it does not contradict the new subsection. For observed summaries without a URL, the unverified note immediately follows the number as explicitly specified; the historical no-observation summary is untouched.

Verification uses the task-authorized direct stages when the pnpm build wrapper fails. Existing Unix-socket tests remain unchanged. No test contacts a platform, no real-account smoke test was attempted, and no Mission e2e spec was edited or run in the sandbox. Host Mission e2e and wrapper reruns belong to the verifier.

All authorized implementation, documentation and local verification work is complete. Independent acceptance, host wrappers and Mission e2e remain external verification gates. The next product unit is REMOTE-3b; no milestone was self-completed.

The candidate remains on `axiom/attempt/REMOTE-3a/1` in the assigned checkout. Intent-to-add makes every new file visible to the assertions. The launcher creates the commit; no commit, push, merge, branch deletion or worktree cleanup was performed. This report is implementation evidence for independent verification, not self-acceptance or Mission completion.

Final evidence files on this machine: `/tmp/remote3a-focused-final-bun.log`, `/tmp/remote3a-targets-final-bun.log`, `/tmp/remote3a-targets-final-node.log`, `/tmp/remote3a-ci-node.log`, `/tmp/remote3a-typecheck-restored.log`, `/tmp/remote3a-quality-final.log`, `/tmp/remote3a-lint-final.log`, `/tmp/remote3a-sidecar-final.log`, and the red reports named above. Initial wrapper failures are in `/tmp/remote3a-initial-red.log` and `/tmp/remote3a-tc-wrapper.log`.
