# REMOTE-2b — implementer report

Date: 2026-11-30. Assigned branch: `axiom/attempt/REMOTE-2b/1`. The supplied brief and `.axiom-work/briefs/REMOTE-2b.verify` are the execution plan and acceptance boundary. Design and Decisions were supplied by the verifier/owner; no new Decision, scope expansion, production delivery, or hosting-platform request was made. This report is an implementation submission for independent verification, not acceptance or a Mission completion decision. The launcher owns the commit and subsequent verification/integration.

## Scope and execution

The initial checkout was clean. Work stayed in the assigned checkout. No model CLI/service, hosting CLI, HTTP request, network push/fetch, real platform, or checkout remote was used. Test pushes/fetches are exclusively between temporary repositories. No dependency or toolchain was installed, rebuilt, moved, copied, or symlinked. TypeScript edits were formatted with `pnpm exec oxfmt` and its output retained; Markdown and JSON were not formatted.

Changed existing product files:

- `src/main/axiom/delivery/mission-deliver.ts`: check the consumed-approval review retry before the original checkDelivery, under the existing lock; pass the artifact reader through.
- `src/main/axiom/delivery/remote-delivery.ts`: keep all behavior through pushed settlement; await review after the transaction, return that settlement unchanged.
- `src/main/axiom/mission-controller/mission-controller.ts`: one import and one three-line recordReview method; exactly four added lines, zero removed, 290 non-empty lines.
- `src/main/axiom/read-models/awaiting-merge.ts`: shape-check the latest matching review row and append the prescribed sentence to the unchanged original sentence.
- `src/main/axiom/read-models/mission-pending.ts`: append the prescribed remote-only approval clause.
- `src/main/runtime/rpc/methods/axiom/mission.ts`: pass the existing plane.artifacts into delivery; no RPC/contract change.

New product files (all under `src/main/axiom/delivery/`): `review-gate.ts`, `review-report.ts`, `review-text.ts`, `review-step.ts`, `review-write.ts`, `review-retry.ts`. New unit files: `review-text.test.ts`, `review-gate.test.ts`, `review-step.test.ts`, `mission-deliver-review.test.ts` in that folder, plus `src/main/axiom/read-models/awaiting-merge-review.test.ts`. New support files in delivery: `review-provider.test-support.ts`, `review-report.test-support.ts`, `review-step.test-support.ts`. No existing unit test or test-support file changed. Also changed: the existing `tests/e2e/mission-remote-delivery.spec.ts`, `docs/reference/control-plane.md`, `docs/reference/orca-mapping.md`, and this report. No file was deleted.

## First delivery, ordered

1. Take the existing process-local Mission lock. The new recordReview check returns no match unless already awaiting merge on this consumed, pushed, latest delivery approval; the initial call therefore continues to the original checkDelivery.
2. Original delivery reads/checks repository and integration head, resolves counterpart, checks targetRef, fetches the temporary/test or user-selected counterpart through existing REMOTE-2a code, verifies target head, records started, pushes the approved integration commit and settles pushed. No change to up_to_date, local delivery, stop data, started or approval.consumed shapes.
3. After the pushed write commits, pass the counterpart, approved record, integration head, original input and caller-supplied artifact reader to openDeliveryReview. The approval has already been consumed and Mission is AWAITING_MERGE.
4. Check remote name, read origin locally, compute pure address candidates, resolve candidates in order, then check sign-in. Any failure produces only its fixed word and optional provider/remedy.
5. Read the stored report through the supplied ArtifactStore reader and validate metadata, content hash, strict UTF-8 and report schema. No report read happens for an unsupported address or missing sign-in.
6. Build deterministic title/body, redact them with the two existing functions in order, and call the selected adapter once with the explicit head/base. Classify the answer without retaining error text; validate optional number and address.
7. Make one audit-only recordReview write. It rechecks current Mission/approval/finalization and drops the result if the Mission no longer waits on this approval. Writer exceptions are contained. Return the pushed settlement even if the review failed or the result write was refused. Release the original lock in finally.

## Asking again, ordered

1. Take the same lock and call the same controller recordReview method before checkDelivery. It requires AWAITING_MERGE; latest delivery approval id equal to the input; CONSUMED with outcome pushed; ready finalization; matching reportSha256/inputsHash. It returns the projected Mission, approval, record and whether the latest Mission review event is review_opened for this approval. It neither consumes nor changes them.
2. If opened, return `{mission, approval}` immediately: no Git, report read, provider resolve, sign-in, create or new audit.
3. Otherwise get the repository and resolveTargetRemote using local reads only. Require a counterpart whose ref equals ready.targetRef. Missing/different counterpart records only target_remote_changed and returns. There is no fetch/push. Read the integration commit from the ready record, not the mutable branch ref; head remains `axiom/integration/<missionId>`, base is the resolved counterpart's short branch.
4. Run steps 4–7 above and answer the checked Mission/approval regardless of review result. Unclassified local-read failure is unknown. Any nonmatching status/approval takes the old checkDelivery and keeps its existing refusal code/data, including CONSUMED on a completed local Mission and PENDING on READY_FOR_APPROVAL.

The controller method is `recordReview(input: ReviewWrite)`, one `this.write('review_write', ...)` delegating to the function beside the exported event constants. One input type serves eligibility reads and optional result writes. No controller lifecycle, approval store/contract, consumption, schema or status changes.

## Gate and report

| Address / condition | Candidates and outcome |
|---|---|
| Counterpart remote not literally origin | remote_not_origin before reading origin |
| parseHostedRemote recognizes GitHub, GitLab, Bitbucket | That provider alone; ssh.github.com becomes github.com |
| parseAzureDevOpsRepoRef recognizes Azure cloud | azure-devops alone; dev.azure.com, canonical dev.azure.com for SSH, or the lowercase visualstudio.com host |
| Azure Server with `_git` convention | No candidates, including when another generic parser would accept it |
| Other parseGiteaRepoRef network host | gitlab then github; append gitea only when the configured ORCA_GITEA_API_BASE_URL hostname matches |
| Disk path, file address, unreadable/failed origin read | No candidates and no provider is asked |
| Candidates all refuse | unsupported_host; Gitea never receives an unbound token |
| First provider resolves | Ask isProviderAuthenticated(id, repoPath, 'local'); false means not_signed_in and reviewCopy(id).authInstruction, with no create |

Candidate computation uses the three existing pure parsers plus URL.hostname for the configured Gitea address. A leading file: protocol is rejected before those parsers: a focused test showed the kernel Azure parser recognizes ssh.dev.azure.com before validating the scheme and would otherwise accept a file URL at that host. This narrow protocol exclusion enforces the brief without changing a kernel parser; `/tmp/remote-2b-file-address-red.log` records the failing expectation and the corresponding green logs cover Bun and Node. It does not use generic forge detection. Self-hosted GitLab and GitHub Enterprise recognition remains the kernel's configured sign-in logic. The gate's canonical/lowercase host is retained only to verify returned review addresses and the verified flag.

The RPC handler takes artifacts from its existing getAxiomControlPlane result. Delivery imports only the structural `Pick<ArtifactStore, 'read'>`; it never names the control-plane getter. readReviewReport accepts only completion_report metadata, application/json before a semicolon, matching Mission, metadata sha256 equal to ready.reportSha256, bytes with that same hash, fatal UTF-8 decoding and CompletionReportSchema. It additionally checks the parsed report's Mission id. Any exception or mismatch becomes report_unreadable. ArtifactStore and finalization are unchanged. RPC tests spy on the plane reader and route to `f.artifacts.read(id)`, since the fixture and plane roots differ; step tests pass their own real store.

## Deterministic text and redaction

The title uses the first usable objective line, normalizes whitespace, drops Unicode Cc control characters, normalizes again after removal, trims, and slices to 100 UTF-16 code units. Empty objective falls back to `Axiom Mission <id>`. No I/O, clock or random data enters reviewText.

Body order is objective/constraints; criteria with covering Task ids; complete Task sections (title, stage, integrated candidate, verification and commands/results, resolution rationale, regression, merge commit, summary, limitations, risks, follow-ups, questions, optional cancellation rationale); plan/report risks; How to revert with promoted merge commits; local artifact id and sha256. Non-integrated Tasks omit fields absent from their report variant. All authored body text is fenced. Example: text containing a run of five backticks is enclosed by six-backtick fence lines; three-backtick content requires four. The existing title rule necessarily leaves the title outside a body fence. Identifiers/stages/status words are the only report-derived text outside body fences.

Each free text is capped at 2,000 code units including the fixed line `[Full text is in the local completion report.]`. The fence is sized from the retained text. The full body stays strictly below 60,000 code units, reserving the fixed skeleton/evidence before retaining whole Task sections in order; trailing sections are dropped with `Further Task sections are in the local completion report.`. To enforce the total even when constraints/criteria/risks/commit lists alone exceed it, those four sections fall back to 12,000 each and omit only whole entries with `Further entries are in the local completion report.`. The size budget uses the larger of raw and redacted lengths, through the same pure redactReviewText composition used at send time: a focused red test proved short KEY=value lines could otherwise expand a 60,000-bounded body to 145,140 units. The final check bounds the transmitted body too. The latter is an explicit defensive interpretation of the global cap, which the brief did not separately budget for non-Task lists. It is covered by a large-constraints assertion and documented. No templates, draft, labels or model rewriting.

Both title and body pass redactContext, then kernel redactString. redacted records whether either final string differs; bodySha256 hashes exactly the body passed to createReview. Secrets are replaced and the review is still attempted. The kernel's labeled-value and KEY=value redactions apply even to ordinary text and commands; the immutable local completion report remains the evidence. No new redaction pattern table.

Exact call object from the implementation (no fourth argument):

```ts
gate.provider.createReview(
  repoPath,
  {
    provider,
    base: target.branch,
    head: integrationHeadRef(input.missionId).slice('refs/heads/'.length),
    title,
    body,
    draft: false,
    useTemplate: false
  },
  'local'
)
```

No worktreePath, per-repository account binding or branch-cache invalidation. The integration branch is not checked out. No URL is built and no browser opens.

## Results and containment

The step test records this opened row (generated identities/hashes abbreviated here):

```text
actor: MissionController; objectKind: mission; objectId: <Mission>; before: null
event: mission.review_opened
after: { approvalId: <approval>, provider: github, verified: true, number: 7,
         url: https://github.com/example/repository/pull/7,
         head: <fixture integration commit>, base: trunk, reused: false,
         bodySha256: <sha256 of sent body>, redacted: false, via: desktop }
```

The real RPC test reads the actual persisted unavailable row after the disk-origin push:

```text
actor: MissionController; objectKind: mission; objectId: <Mission>; before: null
event: mission.review_unavailable
after: { approvalId: <approval>, reason: unsupported_host, via: desktop }
```

A selected provider is retained on unavailable rows; only not_signed_in adds remedy. already_exists with existingReview is opened/reused=true. The step recorder compares its whole projected row; the RPC tests also inspect real stored events. No number unless a positive integer. No URL unless URL parsing succeeds, scheme is http/https, userinfo is absent and hostname equals the gate's host in lowercase. The kept URL is URL.href; rejected optional output does not undo opened.

| Fixed reason | Source |
|---|---|
| remote_not_origin | Counterpart remote name |
| unsupported_host | No address candidate, no resolver claims it, missing create capability, kernel unsupported_provider |
| report_unreadable | Any report read/metadata/hash/UTF-8/schema failure |
| not_signed_in | Authentication false, or kernel auth_required; remedy from reviewCopy |
| validation | Kernel validation |
| unknown_completion | Kernel unknown_completion, timeout, already_exists without existingReview |
| target_remote_changed | Retry counterpart missing or ref differs from stored targetRef |
| unknown | Kernel unknown, push_failed, unknown code, unclassified throw |

openDeliveryReview's try/catch encloses the gate, load, render, redaction, create and result interpretation. It never binds or copies the thrown error. selectReviewProvider separately contains resolver/auth exceptions, retaining the provider only once it resolved. readReviewReport contains artifact errors. retryDeliveryReview contains local read failures. recordReviewResult contains the controller write refusal/error. Raw provider error/cause/output and origin address never enter Axiom audit/error/RPC data. A test marker in a failed create is absent from all audit rows and the RPC answer. Kernel console output remains its separate stated limitation.

## Pending text

The original destination sentence is unchanged, including its fallback. Append only for the latest review row belonging to the consumed approval:

- Opened: ` A pull request #7 is open at https://github.com/example/repository/pull/7.` Number and address fragments disappear independently if absent/invalid. GitLab says merge request. verified=false inserts ` (on a hosting platform Axiom has not verified)` immediately before the period.
- Unavailable: ` No pull request was opened (not_signed_in). Run gh auth login. Delivering again with the same approval retries it; it can also be opened by hand on the hosting platform.` Omit the remedy sentence when absent; use merge request for GitLab. This instruction is supplied by reviewCopy, not a new product string in the writer.
- No matching review: original sentence only. No new action; blocking, since and `['axiom.mission.cancel']` remain unchanged.
- Remote approval pending/granted: append ` A pull or merge request against that branch is then opened where a sign-in for the hosting platform is configured.` after the existing counterpart clause. No targetRef means byte-identical local text.

Read-model validation keeps only a positive integer number; the specified http(s) hostname/optional port/slash/no-whitespace URL shape; remedy matching `^[A-Za-z0-9 _>-]{1,80}$`; and a reason matching `^[a-z_]{1,40}$` (else unknown). Future single-word reasons remain readable by shape. Other fields are not shown. No clickable/manual URL is synthesized.

## Unit evidence design

All three hosted-address files have top-level vi.mock calls for both exact kernel module paths. forge-provider is wholly replaced and exports only a fake getForgeProviderById. hosted-review-creation-provider is loaded with importOriginal and spreads the original module, replacing isProviderAuthenticated with vi.fn; real reviewCopy remains. Fake providers supply all six required members and throw on any unarranged operation; a separate unexpected-call list is asserted empty after each test so a step catch cannot hide a bad fake call. No real provider object remains reachable through the entry point. Pure address parsers are real. No new test uses a timer, polling or a real service. Database-opening tests value-import OrchestrationDb. Test repository commit identities are read with rev-parse; the repository-free text fixture reuses the already-existing finalization fixture's synthetic identity, rather than introducing a typed commit literal.

The 34 exact titles, setup and proof:

1. `the review title is the first line of the objective cut to one hundred characters`: blank lines, tabs, controls and a long objective; proves first usable line, normalization, 100-unit cap and Mission fallback.
2. `every text a model or a person wrote sits in a fence longer than its own backticks`: every free-text slot contains runs of three/five backticks; asserts each inside a six-backtick fence plus candidate/verification/regression/result fields.
3. `an issue reference in a Worker summary stays inside a code block`: summary with fixes #1 and a runtime-built mention; strips fenced regions and proves both absent outside.
4. `a long free text is cut with a fixed line and the whole body stays under the cap`: many long Tasks plus a second case with huge constraints; proves truncation notices, whole trailing Task omission, cap, revert/evidence retention.
5. `the same report always gives the same title and body bytes`: repeats render, compares both strings and unchanged input JSON.
6. `the body points at the local report by artifact id and sha256`: verifies final exact local-evidence sentence.
7. `a github gitlab or bitbucket address names that provider alone`: SCP and HTTPS for each plus SSH GitHub alias; no provider process asked.
8. `an Azure DevOps cloud address names azure-devops and a server address names nothing`: all three cloud forms and a non-cloud `_git` path.
9. `another host is asked as gitlab then github and as gitea only when it is the configured Gitea host`: unset, matching uppercase hostname, different host and invalid configured URL.
10. `a path on disk or a file address names no provider`: absolute/relative disk paths and file URLs, including a file URL naming the Azure SSH host, no provider lookup.
11. `the first candidate that resolves the repository is taken and no later one is asked`: first GitLab hit stops; then GitLab/GitHub miss permits configured Gitea, and all misses produce unsupported_host without authentication.
12. `a provider that resolves is asked whether its sign-in is there`: fake auth false; exact provider/repository/local arguments and instruction.
13. `a counterpart on a remote other than origin opens nothing and says why`: upstream remote; exact refusal fields, no provider lookup.
14. `an origin no provider takes opens nothing and starts no provider`: disk origin; unsupported_host, no provider lookup or artifact read.
15. `a provider without a sign-in sends nothing and records the instruction of that provider`: GitLab resolver hit/auth miss; real reviewCopy text, no create.
16. `a report that no longer matches the approved hash sends nothing`: changed bytes/hash/kind/Mission/media type, invalid UTF-8 bytes and thrown read; each report_unreadable and zero creates.
17. `the review runs from the integration branch to the counterpart branch without a draft or a template`: real local report, fake success; whole create arguments and whole projected audit row, including exact sent-body hash.
18. `an existing review of the branch is recorded as reused`: already_exists with existingReview; opened/reused/number/address.
19. `a secret pattern in the report is redacted in the title and the body before they are sent`: runtime-built pattern and ordinary labeled/env lines; both redactors, absent original, redacted=true and sent-body hash; many env-shaped summaries also prove the redacted transmitted body stays below 60,000.
20. `an address on another host or with credentials is left out of the record`: another host, runtime-built userinfo and file scheme plus negative number; still opened, unsafe fields absent.
21. `only github on its own cloud host is recorded as verified`: Enterprise after GitLab miss and cloud GitLab; false, complementing the cloud GitHub true assertion in 17.
22. `a failed create leaves one fixed word and nothing the provider said`: all eight kernel failure codes mapped individually, remedy only for auth, marker absent.
23. `a create that throws leaves the word unknown and does not reach the delivery`: thrown create yields one unknown record; a second run with throwing controller recorder still resolves and writes nothing extra.
24. `a pushed delivery to an origin on disk records that no provider takes it`: real RPC and disk push; first expectation about the missing-on-main review row, then AWAITING_MERGE and CONSUMED/pushed, single audit identity and no provider.
25. `asking again after the origin became a hosted address opens the review with the consumed approval`: push to disk first, change only clone config, retry through RPC with routed artifact read; unchanged result, opened correct head/base, single consumption/start. Also changes another clone's upstream ref and proves target_remote_changed with no extra create.
26. `asking again after an opened review changes nothing and asks no provider`: third RPC after success; exact same answer, audit list and all provider/auth/create counts.
27. `a Mission that does not wait to be merged cannot ask again`: completed local consumed approval and ready pending approval retain approval_not_granted data; another Mission's approval id retains approval_not_found.
28. `nothing a provider said reaches an audit row or the answer but the fixed word`: validation marker, exact unavailable row, no marker/address in any audit or response; cancel the Mission during a later fake create and prove the stale result is not persisted while the delivery reply stands.
29. `a Mission with an opened review shows its number and address`: injected real audit rows read through pending RPC; exact sentence, independent omission and stable since.
30. `a merge request on GitLab is called a merge request and an unverified platform is named`: exact GitLab/unverified sentence.
31. `a Mission without a review shows the word the instruction and how to ask again`: injected unavailable with/without remedy; exact sentence, one blocking awaiting_merge item, unchanged sole action.
32. `an awaiting merge item without a review record keeps the sentence of today`: no row or unrelated approval row; exact generic and destination sentences.
33. `a review record with an unknown word or a malformed address shows unknown and no address`: invalid reasons/remedies/numbers/addresses removed, unknown shown; future shape-valid word retained.
34. `the approval sentences say that a review is opened where a sign-in is configured`: pending and granted remote clauses, exact unchanged local sentences.

Titles 24–26, 28–31, 33–34 are red; the other 25 are controls. The first red run before product implementation had precisely nine assertion failures and two passing controls among the eleven RPC/read-model titles. The final full six-file baseline substitution check and runner results are recorded below.

## E2E and independent acceptance

The existing spec retains its title, push assertions, fixture helper, disk origin and cancellation. It adds unsupported_host/retry wording after delivery, repeats the same desktop deliver input, asserts AWAITING_MERGE plus CONSUMED/pushed, and checks one awaiting_merge item still naming unsupported_host. No doubles, changed origin, helpers or new spec. It was not run here: the brief reserves the app build, baseline-red e2e and every Mission spec to the verifier on the host. A real-account smoke test is likewise the owner's later authorized trial.

## Limits and explicit interpretations

- Only GitHub on github.com is marked verified in 0.1. Every other platform uses the same path with verified=false and was never exercised against its real service here.
- Counterpart must be on origin. Azure DevOps Server and hosts nobody is signed in to require manual opening. Gitea requires both matching configured address and token.
- What gh/glab themselves do with an explicit head that is not checked out was not tried. GitLab sends both title and body in glab's argument list. The user's ambient sign-in is used; there is no per-repository gh account binding.
- GitHub/GitLab create adapters reuse an open review of head and base; if create is actually retried after a person closes that remote review, those adapters can create a new one. The explicit deliverable-8 local opened no-op takes precedence: once this Mission already has its opened audit, delivering again does not read closure or call create. The brief's general closed-review statement is therefore documented at the adapter boundary, not as automatic reopening of a recorded review. REST adapters reuse a review of the head in any state, including closed or merged.
- Kernel hosted-review branch cache invalidation is omitted, so the panel can show no review until expiry. Kernel failed-create console.warn may contain raw output; Axiom does not persist/return it. No kernel files were changed.
- Kernel redaction rewrites labeled values and KEY=value lines, whether secret or not; review prose/commands can differ from the local evidence.
- With the lock held, probes on unknown hosts can consume glab 10/30 seconds, gh SSH expansion 5 seconds and inventory 30 seconds, plus sign-in 30 seconds and create 60 seconds. GitLab refusals are remembered five minutes, GitHub Enterprise inventory misses one minute; immediate post-login retry may still be unsupported_host.
- The kernel can retain its interpretation of a checkout's origin for the process lifetime. Changing that address during application execution may require restart to stop using the old interpretation. A differing pushurl/insteadOf can send the branch and review to different places.
- Lost success replies become unknown_completion or unknown; retry create can discover an existing review. Retry uses the consumed approval because report text and recorded head/base remain fixed. No outbox, persisted lock, SourceControlHost delivery port or restart recovery was added.
- Code blocks neutralize authored body Markdown; the real platforms' handling of closing words inside them and the external GitHub size limit were not tested. Non-Task overflow fallback and the extra bytes/hash/report-Mission checks are defensive details beyond the minimum checklist, within its scope.
- The text is never updated after creation. Nothing is read back (REMOTE-3). No new-review-page link or browser action is built (M4-11b).

## Verification record

Local working-tree checks are not independent Candidate verification; remaining host-only checks and final acceptance belong to the verifier. Node was selected from this machine's existing `/Users/henry/.nvm/versions/node/v24.21.0/bin`; pnpm is 12.14.0, Bun is the repository-pinned 1.4.3 runner, Vitest is 5.0.5, Git is 2.54.0 (Apple Git-157). The shell initially defaulted to Node 20 and could not select pnpm; selecting installed Node 24 resolved that without installation.

`pnpm test`, `pnpm tc` and `pnpm run typecheck:e2e` each hit the documented build:packages/tsx Unix socket `listen EPERM`. No build-step debugging or rebuild was attempted. Authorized direct stages were used: `node config/scripts/run-vitest.mjs run --config config/vitest.config.ts ...`; `node config/scripts/run-typecheck-projects-in-parallel.mjs`; `node config/scripts/run-e2e-typecheck.mjs`; and `bash .axiom-work/scripts/ci-axiom-unit.sh`. Wrapper logs: `/tmp/remote-2b-initial-red.log` initially held the test-wrapper error before the first red runner replaced it, `/tmp/remote-2b-tc-wrapper.log`, `/tmp/remote-2b-e2e-wrapper.log`. The wrapper failure itself is recorded here, not represented as a passing wrapper.

`git add --intent-to-add` on the actual index failed with index.lock Operation not permitted. Git-based scope, added-line and pin checks therefore use `GIT_INDEX_FILE=/tmp/remote-2b-git.xAhv0M/index`, `GIT_OBJECT_DIRECTORY=/tmp/remote-2b-git.xAhv0M/objects`, `GIT_ALTERNATE_OBJECT_DIRECTORIES=/Users/henry/Documents/Axiom/.git/objects`. The temporary index started with git read-tree HEAD, then registered new files using intent-to-add (forced for this ignored report). These variables were never passed to any unit/type test run. No actual index, branch history or refs were modified.

The baseline is main/HEAD `38aa490bbb` in this assigned checkout; the brief's surveyed code and later decision revisions are present. The final red procedure saved the six named changed product files in a new OS temporary directory, wrote each from `git show main:<path>`, ran all five new files (without typechecking the baseline), then restored all six in finally and checked equality byte-for-byte. `/tmp/remote-2b-red-final.log` and `.json` contain precisely 9 failures and 25 passes. Each failure begins AssertionError: the four delivery titles fail on the missing first review audit; the five read-model titles fail on absent review/approval sentence fragments. No load, TypeError, ReferenceError or timeout failure. The 25 controls, including the redaction-expansion assertion, pass with the six main files. No baseline substitutions remain.

Initial lint found 36 formatting/import-rule findings (required braces, import type syntax, control-character regex spelling and template preference); they were fixed in allowed files, formatted and rechecked without disabling rules. Self-review found the separate redaction expansion cap case: `/tmp/remote-2b-redaction-cap-red.log` shows 145140 < 60000 failing at the size assertion; `/tmp/remote-2b-redaction-cap-green.log` shows the 17 text/step tests passing after sizing both forms. Final rerun results follow below.

E2E compiler stage: `/tmp/remote-2b-e2e-types.log` reports 226 errors in 123 files, including 5 imported mobile errors. Under tests/, current errors total 221 against baseline 222, with **zero per-file increases** and no diagnostic in mission-remote-delivery.spec.ts. The strict `node config/scripts/check-e2e-typecheck-ratchet.mjs` exits 1 only because unchanged `tests/e2e/relay-region-correction.unit.test.ts` has 0 errors but baseline still says 1; `/tmp/remote-2b-e2e-ratchet.log` requests pruning. The baseline is out of scope and was left untouched. This meets at-or-under numerically but is not claimed as a clean strict-ratchet command.

The broad Bun run encounters four sandbox-only failures, all `listen EPERM` in UnixSocketTransport.start; they are left unchanged as instructed:

- `src/main/runtime/orchestration-message-delivery-identity.test.ts`: keeps the built CLI count and Delivery output aligned with isolated SQLite state.
- `src/main/runtime/orchestration-cli-subprocess.test.ts`: emits newline-flushed JSON keepalives to stderr while waiting.
- The same file: validates reset scopes against an isolated runtime through the built CLI.
- The same file: creates a late dependent as ready through the built CLI and runtime.

No e2e app/spec or real hosting platform was run. The verifier must run the wrappers, every Mission spec, e2e baseline-red check, and independent Candidate/integrated-tree checks on the host.



## Final gate results and delivery state

| Command / check | Observed result | Local log |
|---|---|---|
| `pnpm exec oxfmt` on the 21 changed/new TypeScript files, with the final two gate files reformatted after the protocol guard | Formatter output retained; no unrelated file formatted | Command output in session; git diff --check clean |
| `node config/scripts/run-vitest.mjs run --config config/vitest.config.ts <five new files>` | **34/34 pass**, 5 files, final restored implementation including both edge cases | `/tmp/remote-2b-green-bun.log` |
| `ORCA_BACKGROUND_LAUNCH=1 pnpm exec vitest run --config config/vitest.config.ts <five new files>` | **34/34 pass**, 5 files under Node | `/tmp/remote-2b-green-node.log` |
| Six-file main substitution, same five new test files | **9 expected assertion failures, 25 passing controls**, all six files restored byte for byte | `/tmp/remote-2b-red-final.log`, `/tmp/remote-2b-red-final.json` |
| `node config/scripts/run-vitest.mjs run --config config/vitest.config.ts $(sed -n 's/^targets: //p' .axiom-work/briefs/REMOTE-2b.verify)` | **5334 pass, 4 socket EPERM failures, 7 existing skips**; 647 files pass, 2 fail, 1 skipped. The four failures are listed above; no Axiom or new-test failure | `/tmp/remote-2b-bun-final.log` |
| `bash .axiom-work/scripts/ci-axiom-unit.sh` | **3048 pass, 1 existing skip**, all 403 files pass under CI's Node command | `/tmp/remote-2b-node-final.log` |
| Focused delivery/read regression and kernel forge-provider tests | **91/91 pass**, 12 files; includes the unchanged remote delivery, delivery reads, delivery RPC/refusal and forge-provider tests | `/tmp/remote-2b-focused-final.log` |
| `node config/scripts/run-typecheck-projects-in-parallel.mjs`, three sequential final runs | **All three exit 0**, all four compiler projects clean per run (node, web, CLI, process-host tests) | `/tmp/remote-2b-final-tc-1.log`, `-2.log`, `-3.log` |
| `pnpm run check:code-quality:changed` | **Exit 0**, zero new findings across all seven reported categories | `/tmp/remote-2b-quality-verified.log` |
| `pnpm lint` | **Exit 0**, all gates, including RPC catalog; existing unrelated docs/site warnings remain informational | `/tmp/remote-2b-lint-verified.log` |
| `node config/scripts/run-e2e-typecheck.mjs` and strict ratchet | At/under baseline with **221 tests/ errors vs 222** and no increases; compiler exits 1 on grandfathered diagnostics, strict ratchet exits 1 requesting the unrelated one-entry prune described above | `/tmp/remote-2b-e2e-types.log`, `/tmp/remote-2b-e2e-ratchet.log` |
| Every assertion of `.axiom-work/briefs/REMOTE-2b.verify`, executed individually using the temporary Git index/object directory | **121 assertions, 0 failures**, including final scope, all literal/title/ban checks, line budgets, seam and prior-pin scripts | `/tmp/remote-2b-sidecar-final.log` |
| `python3 -I .axiom-work/scripts/union-sidecar-check.py "$PWD"` (included in final assertions) | **retired 31; ran 3532 skipped 1079 failed 0 unique 4642** | Same sidecar log; earlier standalone `/tmp/remote-2b-union.log` |
| `python3 .axiom-work/scripts/upstream3-seam-check.py` | **137 touchpoints, 0 dropped** | Same sidecar log; standalone `/tmp/remote-2b-seams.log` |
| Git whitespace/scope review | `git diff --check main` clean, all changed paths allowed, no deletes or existing unit/support edits | Final session check using temporary index |

The broad Bun/Node CI reruns include the redacted-size fix; the final four-line file-protocol guard was then verified by all 34 new tests under **both** runners, all three compiler passes, quality/lint, final baseline-red check and the full sidecar. No broad results are represented as a subsequent run of that last guard. The extra gate-specific Bun/Node runs also pass 6/6 each (`/tmp/remote-2b-file-address-green.log`, `/tmp/remote-2b-gate-node.log`).

The five-file placeholders in the table expand, in order, to `src/main/axiom/delivery/review-text.test.ts`, `review-gate.test.ts`, `review-step.test.ts`, `mission-deliver-review.test.ts` in the same directory, and `src/main/axiom/read-models/awaiting-merge-review.test.ts`. No new title was added for the two edge cases; they strengthen the specified titles 10 and 19.

Final line budgets (added/removed against main): mission-deliver 25/1; remote-delivery 28/4; MissionController 4/0 and 290 non-empty lines; awaiting-merge 52/3; mission-pending 1/1; RPC mission 2/2; control-plane.md 35/1; orca-mapping.md 1/1; e2e spec 15/0. New product files total **543** physical lines, below 640; every touched TypeScript file is below 300. The longest new unit file is 274 lines.

Implementation, requested tests, docs and report are present. Assigned branch/worktree is preserved and changes are uncommitted for the launcher. No approval was requested, no external message sent, no PR opened, no branch delivered or merged. Remaining work belongs to independent verification: host wrappers/socket tests, all Mission e2e specs and the e2e main-substitution failure, then the launcher's immutable Candidate and integration decision. The out-of-scope e2e baseline prune and live hosting trial remain explicit limitations, not claimed successes.

## Exact documentation additions and corrections

Each entry reproduces the complete added or corrected source line, so every new sentence is associated with its final line. No heading was removed or renamed.

`docs/reference/control-plane.md:674`

> AWAITING_MERGE 非终态：合同允许 COMPLETED、PAUSED、BLOCKED、FAILED、CANCELED，PAUSED / BLOCKED 可恢复到它；占用 repository 与 targetBranch，第二个 Mission 无法开始。待处理视图有一个 blocking 的 awaiting_merge，since 为批准的 executedAt，唯一 action 为 axiom.mission.cancel；句子说明分支已推、等人在托管平台合并，消费审计完整时列出 remote/branch 与提交前七位，旧审计缺字段时仍给普通句子。REMOTE-3 前没有自动离开它的路径，实际只能暂停、阻塞、失败或取消；REMOTE-2b 在推送结算后紧接着尝试开 PR 或 MR，见下一节。

`docs/reference/control-plane.md:678`

> ### Review on the hosting platform（REMOTE-2b）

`docs/reference/control-plane.md:680`

> REMOTE-2a 的 pushed 结算提交之后，同一次 `axiom.mission.deliver` 在 controller 写事务之外尝试打开 review；此前的检查、抓取、推送、消费和审计形状不变。无论 review 成功与否，交付都已发生：Mission 保持 AWAITING_MERGE，Approval 保持 CONSUMED / pushed，RPC 仍返回结算时的 `{mission, approval}`。本地与 up_to_date 路径不做这一步。没有模型参与、没有新 RPC、参数、状态、表或 schema step。

`docs/reference/control-plane.md:682`

> 入口先要求对应分支的 remote 字面等于 origin，否则 remote_not_origin，不读地址。随后只用 Axiom 的 git read 读取 `git remote get-url origin`；读取失败按没有候选处理。纯函数先排除 file:（内核 Azure parser 在检查 scheme 前认 SSH host），再用 parseHostedRemote 识别 github.com（含 ssh.github.com 的规范化）、gitlab.com、bitbucket.org，各只给一个候选；否则 parseAzureDevOpsRepoRef 识别 dev.azure.com、ssh.dev.azure.com、*.visualstudio.com 的云端地址，只给 azure-devops（SSH 的 host 记 dev.azure.com）。其它主机若被 Azure 的 `_git` 约定识别为 Server，直接没有候选；否则 parseGiteaRepoRef 识别网络地址，按 gitlab、github 排列，只有主机等于 `ORCA_GITEA_API_BASE_URL` 的 hostname 才追加 gitea。磁盘路径、file:、Azure DevOps Server 没有候选；未知主机不会仅凭 Gitea 的宽泛认领而获得它的 token。

`docs/reference/control-plane.md:684`

> 候选按顺序经 getForgeProviderById 的 resolveRepository，context 为 `{repoPath, executionHostId:'local'}`，首个 truthy 者胜出，其后不问。众所周知的云端只读地址；其它主机走内核的 glab 登录探测，再走 gh 的 Enterprise 登录库存（SSH 别名由内核本地展开）。都不认领则 unsupported_host。选定后先问 `isProviderAuthenticated(id, repoPath, 'local')`；没有登录（含缺 CLI）只记 not_signed_in 与 reviewCopy 的 authInstruction，绝不 create。Gitea 同时需要匹配的配置地址与 token；其余不认识或未登录的主机由人手动开。

`docs/reference/control-plane.md:686`

> RPC 把 plane 的 artifacts 传给交付，delivery 不自行找 Control Plane。主进程读 ready.reportArtifactId：metadata.kind 必须 completion_report，mediaType 分号前必须 application/json，missionId 必须相同，sha256 必须等于 ready.reportSha256（也是已消费 Approval.inputsHash）；再核对 bytes 的 hash，严格 UTF-8 解码并用 CompletionReportSchema 解析，内容的 Mission id 也须相同。读取、解码、校验或解析失败都只是 report_unreadable，不发送内容；不改 ArtifactStore、报告合同或收尾。

`docs/reference/control-plane.md:688`

> reviewText 是纯函数：标题取 objective 第一个可用行，压缩空白、去控制字符、截至 100 字符，无可用行则 Axiom Mission 加 Mission id。正文固定顺序：目标与约束；验收 criterion 及覆盖它的 Task ids；每个 Task 的标题、stage、候选提交、验证状态与每条命令及结果、人工处置理由、集成树回归状态与 merge commit、summary、limitations、risks、follow-ups、open questions、可选取消理由；计划风险与报告风险；How to revert 的 merge commits；最后用 artifact id 和 sha256 指向本地完整证据。报告内人或模型写的所有正文文本均进代码围栏，反引号长度大于其中最长连续反引号且至少三；避免把 Worker 的 fixes #12、提及、链接或图片当作平台 Markdown。标题是按上述规则取得的普通标题；平台对代码块内关闭 issue 词的处理未实测。

`docs/reference/control-plane.md:690`

> 每段自由文本最多 2,000 字符（含固定截断提示），超出写 `[Full text is in the local completion report.]`。正文严格小于 60,000 字符，从末尾省掉完整 Task 段并写 `Further Task sections are in the local completion report.`；若非 Task 列表本身已接近总限，四个固定部分各限 12,000 字符，只省完整条目并提示本地报告，保留骨架与结尾证据。预算同时取未脱敏与脱敏后的较长者，避免短值替换变长后超过正文总限。相同报告与证据引用得到相同字节；不读模板，不开 draft。60,000 为保守预算，所依据的 GitHub 65,536 上限未向真实平台验证。

`docs/reference/control-plane.md:692`

> 标题与正文依次经 redactContext、内核 redactString；命中仍发送脱敏文本，不让不可编辑的完成报告卡住交付。任一变化写 redacted=true；bodySha256 是实际发送正文的 sha256。没有第三份规则表。内核也改写带标签的值与 KEY=value 行，无论是否秘密，因此 review 中的句子或命令可能不同，本地报告仍是证据。

`docs/reference/control-plane.md:694`

> 直接调用所选适配器的 `createReview(repoPath, {provider, base: counterpart.branch, head: 'axiom/integration/<missionId>', title, body, draft:false, useTemplate:false}, 'local')`。没有 options、worktreePath、按 repository 绑定的 gh 账号、labels、reviewers 或 assignees；使用用户环境中的登录。绕过要求当前 checkout 分支的 createHostedReview，不调用它，也不做内核 branch cache invalidation，source-control 面板可能直到 cache 到期仍显示 no review。不打开浏览器、不构造任何链接；M4-11b 才有平台新 review 页按钮与复制标题、正文的按钮。

`docs/reference/control-plane.md:696`

> 成功以及 already_exists 且有 existingReview 都记 `mission.review_opened`：after 为 `{approvalId, provider, verified, number?, url?, head, base, reused, bodySha256, redacted, via}`；head 是集成提交，base 是对应远端分支短名；reused 只在后一种为 true；verified 只有 github 且 gate host=github.com 才为 true。number 只留正整数，url 只留能解析为 http/https、没有 username/password、hostname 小写后等于 gate host 的地址；不合格字段省略但仍算 opened。其它结果记 `mission.review_unavailable`：after 为 `{approvalId, reason, provider?, remedy?, via}`，provider 在已选定后才有，remedy 只给 not_signed_in，取 reviewCopy。两者均 objectKind=mission、objectId=missionId、actor=MissionController、before=null；事件常量就在 writer 旁。

`docs/reference/control-plane.md:698`

> 原因固定为八词：remote_not_origin 是远端名不符；unsupported_host 是地址没有候选、无候选认领或内核 unsupported_provider；report_unreadable 是报告读取检查失败；not_signed_in 是登录检查失败或内核 auth_required；validation 来自内核 validation；unknown_completion 来自 unknown_completion、timeout 或没有 existingReview 的 already_exists；target_remote_changed 仅在重试时对应 ref 不同或消失；unknown 包含 unknown、push_failed、未知代码与任何未分类异常。review-step 的 catch 不传播 error、cause、stdout、stderr、HTTP body 或 origin 地址，只写固定词；controller 写若被拒也吞掉，不改变交付答复。

`docs/reference/control-plane.md:700`

> MissionController 只新增 recordReview，一个 write 包住 delivery/review-write 的函数。同一个输入可只查资格或带结果写一行：必须 AWAITING_MERGE、该 Mission 最新 delivery Approval 的 id 相符且 CONSUMED / pushed、最新 finalization 为 ready 且 report hash 相符；否则不写。它同时读 Mission 最新 review 事件是否为本批准的 review_opened；是则不再写结果。过程不改 Mission 或 Approval。

`docs/reference/control-plane.md:702`

> 再次调用相同桌面方法与已消费批准 id，先取原 delivery 锁并做上述检查；已有 opened 就原样回答，不读 Git、报告或 provider；否则重新本地 resolveTargetRemote，ref 必须等于 ready.targetRef，不同或没有对应分支记 target_remote_changed。相同则只跑 review，用记录中的 integrationHead、固定分支 head 和该 counterpart 的 base，不 fetch、不 push、不再消费或请求批准。其它 id、Approval 状态与 Mission 状态原封不动交给原 checkDelivery，保留原拒绝代码与 data。文本只由已批准报告决定；重试合法性与结果落盘都在 controller 检查，Mission 已改变时不落结果。

`docs/reference/control-plane.md:704`

> awaiting_merge 保留原句（有目的地审计时含 remote/branch 与提交前七位，否则普通句）、blocking=true、since、唯一 axiom.mission.cancel action。最新 review 行须属于已消费批准：opened 追加 ` A <label> #<number> is open at <url>.`，无 number 或 url 省相应片段，verified=false 在句号前加 ` (on a hosting platform Axiom has not verified)`；label 在 gitlab 为 merge request，其余 pull request。unavailable 追加 ` No <label> was opened (<reason>).`，有 remedy 再加空格、remedy 与句号，然后 ` Delivering again with the same approval retries it; it can also be opened by hand on the hosting platform.`。没有相符行时原句逐字不变。

`docs/reference/control-plane.md:706`

> 读取按形状：reason 匹配 ^[a-z_]{1,40}$，否则 unknown；number 为正整数；url 须 http:// 或 https://、字母数字点连字符 hostname、可选数字 port、斜线及无空白后缀；remedy 须 ^[A-Za-z0-9 _>-]{1,80}$。无效可选字段省略，不展示其它字段，不构造链接。批准前 pending 与 granted 仅当 ready 有 targetRef 时，在原远端说明后加 ` A pull or merge request against that branch is then opened where a sign-in for the hosting platform is configured.`；本地句子不变。

`docs/reference/control-plane.md:708`

> 限制：0.1 只将 github.com 的 GitHub 记为已验证，其余均未验证；所有测试只用 fake provider，真实账号试用留给所有者首次上手前。对应远端必须 origin；Server、未登录主机手动开。gh / glab 显式 head 未 checkout 的自身行为未试；GitHub / GitLab 在 create 内只复用该 head/base 的 open review，若执行 create 时旧 review 已关闭可开新 review；但本地已有 opened 记录的重试不读回、不重开。三个 REST 适配按 head 查任何状态，closed / merged 也可能 reused。失败 create 的原始输出仍可能由内核 console.warn 写到控制台（不进入 Axiom 的错误、审计或答复）；GitLab 把标题与正文放在 glab 参数列表。

`docs/reference/control-plane.md:710`

> 锁持有期间可能等非已知主机的 glab 10/30 秒探测、gh 的 SSH 展开 5 秒与库存 30 秒、一次登录检查 30 秒、create 60 秒。内核记住被拒的 GitLab 主机探测五分钟、GitHub Enterprise 库存 miss 一分钟，刚登录后重试可能暂时仍 unsupported_host；checkout 的 origin 解析还可能缓存到进程结束，改地址后须重启才按新地址。pushurl / insteadOf 使推送地址和 origin fetch 地址不同时，分支与 review 可能在不同地方。远端已开而答复丢失会是 unknown_completion 或 unknown，再次 create 可找到它；创建后不更新文本，也不读回 CI、review 或合并（REMOTE-3）。进程内锁和同调用副作用保留，outbox、SourceControlHost 端口与自动重启恢复在 0.1 之后（D87 第 46 件修订）。

`docs/reference/orca-mapping.md:206`

> | `axiom.mission.deliver` | missionId、approvalId（严格对象，无 resolver） | M4-8a / REMOTE-2a：校验最新 GRANTED / 报告 / 到期与集成头；无对应远端时本地 CAS 快进并 COMPLETED；有对应远端时重取目标，变化则 FINALIZING，否则只推批准提交、消费 Approval 并 AWAITING_MERGE（目标已是集成提交则 up_to_date / COMPLETED）；REMOTE-2b 紧接着按 origin 的地址与登录开 pull/merge request，失败记固定词，原批准可只重试 review | M | 已注册 / 已实现；desktop_only；无 CLI / MCP |
