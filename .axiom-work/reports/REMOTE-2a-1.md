# REMOTE-2a — attempt 1

Implementation is ready for the verifier on the assigned `axiom/attempt/REMOTE-2a/1` branch, subject to the explicitly recorded sandbox/host checks below. The launcher owns committing; the verifier owns independent review and host E2E. No immutable Candidate commit was created by this attempt.

## Execution plan and scope

The supplied planner brief is the approved execution unit in M4. Implement the new status and exact glossary line, remote delivery and sanitized classification, transactional settlement and pending reads; prove them with the 26 named tests, retain local behavior, update two E2E specs and the scoped documentation. Verify with focused and broad unit runs under both runners, three compiler-stage runs, changed-code quality, lint, E2E typecheck, runtime catalog, the sidecar union and upstream seam check, and the required eight-file red substitution. No PR, renderer logic, merge observation, schema step, dependency changes, or external model calls.

## Environment

The shell initially selected Node 20; selected the repository-installed Node 24.21.0 through nvm, with pnpm 12.14.0. Typecheck wrappers hit the documented package-build `tsx` socket `listen EPERM`; direct compiler stages are used. The normal Git index is read-only (`index.lock: Operation not permitted`); assertions use a temporary index and object directory with this checkout's objects as alternates. Those Git environment variables are never passed to tests.

## Delivery order

All three paths first acquire the existing process-local Mission lock, run `checkDelivery`, read the repository path and integration commit, and stop with `integration_head_unexpected` if that commit differs from the approved finalization record. Resolution happens only after that comparison. A local read failure is sanitized as `delivery_unavailable` / `git_unreadable`; the lock is released in `finally`.

Local, with neither a resolved counterpart nor a recorded `targetRef`:

1. Resolve the counterpart and compare absence with the record. Other remotes do not select remote delivery.
2. Read `refs/heads/<targetBranch>^{commit}`. Missing or moved target returns to FINALIZING, commits that transition, requests scheduling, and refuses with `delivery_inputs_changed`.
3. Matching target and integration heads consume the approval with `up_to_date` and complete without a write.
4. Read `merge.verifySignatures`; stop when true. Otherwise persist `mission.delivery_started`.
5. Call the unchanged `advanceLocalBranch` with repository hooks on, the recorded old head, approved new head, and the delivery reflog message.
6. A confirmed write consumes the approval with `fast_forwarded` and completes. A moved target returns to finalization; a checked-out target stops; an unconfirmed write is `delivery_unavailable` / `write_not_taken`.

Remote, with the resolved counterpart's `ref` equal to the recorded `targetRef`:

1. Fetch that counterpart through `fetchTargetRemote`. A failed fetch stops with `target_remote_unavailable` and its seven-word fetch vocabulary. Missing remote branch returns to finalization with `target_branch_not_found`.
2. Compare the fetched commit to the record's `targetHead`. A mismatch returns to finalization with `target_branch_moved`, preserving the granted approval until a new finalization supersedes it.
3. If the fetched target equals the approved integration commit, consume with `up_to_date` and complete. Do not move the local target branch.
4. Persist `mission.delivery_started`, including the remote name and destination branch short name. Do not read merge signature configuration on this path.
5. Push the approved commit to the explicit integration ref through the hookless Git boundary. Parse only the matching porcelain ref line or the fixed failure classification.
6. `pushed` consumes the approval and transitions to AWAITING_MERGE in one controller write. Otherwise append the stopped audit, refuse with `delivery_stopped`, preserve READY_FOR_APPROVAL and GRANTED, and allow the same approval on the next call.

Changed counterpart:

1. After the common checks, compare `target?.ref` with `record.targetRef`.
2. Appearance, disappearance, or a different tracking ref settles `inputs_changed` / `target_remote_changed` without fetching or pushing.
3. The existing controller transaction moves to FINALIZING, then requests scheduling and throws `delivery_inputs_changed`. The approval remains GRANTED and will become stale when finalization creates its replacement.

## Push arguments and result boundary

`delivery-push.ts` builds exactly this array, in order:

```ts
[
  ...hooks,
  '-c', 'push.followTags=false',
  'push', '--porcelain', '--no-recurse-submodules', '--',
  remote, `${head}:${destination}`
]
```

`hooks` is supplied only by `withHooklessGit`. `-c push.followTags=false` prevents repository configuration from sending annotated tags; `push` is the single remote write command; `--porcelain` supplies ref-level evidence; `--no-recurse-submodules` excludes submodule pushes; `--` ends options before the configured remote name; `head` is the commit read and checked against the report, and `destination` is `integrationHeadRef(missionId)`. There is one explicit refspec, with no leading plus. No force, upstream-setting, tags, mirror, all, deletion, prune, or hook-bypass flag is added. Hooks are disabled through the existing scoped helper, with timeout 120000 ms and confine false. The existing `retryOnGitLockContention` surrounds that one command; there is no new retry loop.

`deliveryPushAnswer({stdout, stderr, timedOut, destination})` is pure and accepts unknown output values so Buffer and non-string values become empty text. Rules in order:

1. A timeout always yields `timeout`, even if stdout contains a successful ref line.
2. Find the three-tab-field stdout line whose second field ends in `:` plus the destination ref. `*`, `=` and space mean pushed. `!` with the two non-fast-forward prefixes means `non_fast_forward`; other `!` means `rejected`; any other matching flag means `unknown`.
3. Without that line, check the three known denied-permission sentences first, then accept only authentication, unreachable and repository from `fetchFailureDetail`. Other classifications and missing or unreadable text yield unknown. Exit code alone never establishes success.

Samples below use `D` for the actual destination ref, and `\t` for a tab. No commit ids or credential-shaped literals are manufactured in tests.

| Result | Example input |
|---|---|
| pushed | stdout `*\tHEAD:D\t[new branch]`, or space / `=` flags |
| timeout | `timedOut: true`, any output |
| non_fast_forward | stdout `!\tHEAD:D\t[rejected] (fetch first)`; also `(non-fast-forward)` |
| rejected | stdout `!\tHEAD:D\t[remote rejected] (pre-receive hook declined)` |
| permission | stderr `remote: Permission to repository denied to user.`; the ERROR prefix and read-only-key sentence also tested |
| authentication | stderr `fatal: Authentication failed` |
| unreachable | stderr `fatal: Could not resolve host: example.invalid` |
| repository | stderr `remote: Repository not found.` |
| unknown | empty stdout/stderr, an unrecognized matching flag, or `fatal: bad object refs/remotes/origin/topic` |

The catch in `pushDelivery` contains both successful and rejected Git output: it reads unknown caught properties using structural checks, passes them to the classifier, and returns only its literal result. It never rethrows the original error or sets a cause. The remote-delivery fetch catch likewise replaces a local read exception with the fixed delivery-unavailable error. The failure RPC and audit tests inspect all rows and captured console.log/warn/error arguments for a server-hook marker and the mirror address; neither escapes.

## Writes and audit examples

The following rows use the real-repository test's variables rather than embedding ephemeral ids or commits. All timestamps come from the existing controller clock.

- `started`: before the push, `mission.delivery_started`, actor `user`, objectKind `mission`, objectId `f.missionId`, before null, after exactly `{approvalId: f.approval.id, targetBranch: 'main', from: f.r.initial, to: f.head, via: 'desktop', remote: 'origin', branch: f.branch}`.
- `stopped`: a rejecting mirror hook produces `mission.delivery_stopped`, actor `MissionController`, objectKind `mission`, objectId `f.missionId`, before null, after exactly `{approvalId: f.approval.id, targetBranch: 'main', reason: 'push_failed', failure: 'rejected', via: 'desktop'}`. The refusal includes missionId and those fields except via. Fetch stops use the same shape with target_remote_unavailable and the fetch failure word. Mission and approval are unchanged.
- `completed` with pushed: `approval.consumed`, actor `MissionController`, objectKind `approval`, objectId `f.approval.id`, before `{status: 'GRANTED'}`, after exactly `{id: f.approval.id, inputsHash: f.approval.inputsHash, outcome: 'pushed', executedAt: result.approval.executedAt, targetBranch: 'main', from: f.r.initial, to: f.head, via: 'desktop', remote: 'origin', branch: f.branch}`. In the same controller write, `mission.status.after` contains `{status: 'AWAITING_MERGE', reason: 'pushed'}`. `DELIVERY_CONSUMED_EVENT` is exported beside consume and used by the new reader. The two previous completion outcomes still lead to COMPLETED / delivered.

The stop union requires a fetch failure for target_remote_unavailable and a push failure for push_failed. The pushed completion requires destination fields. Approval schema/store, delivery-check, decision and request code are unchanged.

## Mission statuses and pending text

| Place | Action |
|---|---|
| lifecycle.ts, MISSION_STATUSES | Added AWAITING_MERGE; it is not terminal. |
| lifecycle.ts, MISSION_TRANSITIONS | READY_FOR_APPROVAL gains AWAITING_MERGE; the new row allows COMPLETED, PAUSED, BLOCKED, FAILED, CANCELED; PAUSED and BLOCKED restore it. No automatic completion path is implemented. |
| lifecycle.test.ts, missionRows | Only the two specified rows changed. |
| GLOSSARY.md §4.1 fenced block | Added exactly the supplied line, directly after the first state-machine line; no other edit. |
| stage-labels.ts | Added Awaiting merge / 待合并. |
| locale en.json / zh.json | Added one entry each next to READY_FOR_APPROVAL, preserving all other bytes. |
| en-runtime-required.json | Hand-added the one AWAITING_MERGE line directly after ANALYZING under missions.statuses; no generator fix or JSON formatter. The unflagged generator exited 0, noting two pre-existing harmless no-longer-required entries, which are retained. |
| mission-start-guard.ts | Added AWAITING_MERGE to the four holding states. Existing paused/blocked-history handling already covers restoration from it. |
| delivery-write.ts | pushed settles into the new state; existing local outcomes are unchanged. |
| mission-pending.ts / awaiting-merge.ts | New waiting item; remote approval sentences are extended only when ready.targetRef is present. |
| task-waiting-on.ts, humanMissionStatuses | Unchanged; it enumerates human-wait conditions for Tasks, not every unfinished Mission. |
| mission-pending.ts planning branch | Unchanged; the new status is handled before it. |
| delivery-decision.ts / delivery-check.ts | Unchanged; granting and starting delivery still require READY_FOR_APPROVAL. |
| control-plane-boot.ts resume round | Unchanged; this Task adds no automatic work while waiting for merge. |
| recovery-service.ts / mission-lifecycle.ts | Unchanged; generic non-terminal rules already cover the new status. Existing exhaustive lifecycle and waiting-on tests pass with the extended contract. |
| renderer status display / pause and cancel | No renderer code change; labels use the existing runtime key and actions use the transition contract. |
| control-plane.md holding-rule quote | Original paragraph preserved; one following sentence adds the new holding state. |
| mission-start.test.ts | Its original manually listed holding cases are unchanged; the new dedicated file tests the new state. |

Remote pending/granted text retains its original sentence and adds: ` This delivery pushes the integration branch to the remote; target counterpart refs/remotes/origin/main.` The counterpart is the actual ready.targetRef. The two original local sentences are asserted exactly in test 25.

The new fixed stop sentences are:

- `The remote counterpart of target branch main could not be fetched (unreachable). The same approval can be used once the remote is reachable.`
- `The push of the integration branch was not confirmed (rejected). Delivering again with the same approval is safe.`

The failure field is accepted by shape `/^[a-z_]{1,40}$/`; malformed or missing values become unknown. Unrecognized stop reasons are ignored. After pushing, the one blocking item is awaiting_merge, since approval.executedAt, with only axiom.mission.cancel. Its sentence is `The integration branch was pushed as <remote>/<branch> at <first seven commit characters> and waits to be merged on the hosting platform.` Missing audit destination fields produce `The integration branch was pushed and waits to be merged on the hosting platform.`

## The 26 required unit titles

The real-repository fixture creates a source, mirror and clone under the OS temporary directory using remoteRepository. It restores the real counterpart resolver after rpcFixture, points showRepo at the clone, reuses finalizationFixture's settled Task/evidence setup, creates and reads a real integration commit and branch, records that head, and calls executeFinalization against real Git. The report and delivery approval are therefore produced through normal finalization with the actual remote targetRef. The desktop RPC grants that approval. Delivery calls use the same desktop RPC dispatcher. The existing synthetic deliveryFixture and its test-support file are unchanged.

| # | Literal title | Setup and proof |
|---|---|---|
| 1 | a Mission can wait to be merged after its delivery approval and then complete | First assertion is READY_FOR_APPROVAL → AWAITING_MERGE; then completion is legal, execution is not, and the state is nonterminal. |
| 2 | a Mission that waits to be merged can be paused blocked failed and canceled like any unfinished one | First assertion checks status membership; verifies all four interruption exits and pause/block restoration. |
| 3 | the status that waits to be merged has a label in both languages | Reads the existing label record and checks both exact labels. |
| 4 | a new ref a fast-forward and an up to date ref count as pushed | Real porcelain-shaped strings, three successful flags, and an unrelated ref preceding the matching ref. |
| 5 | a ref the remote has moved past is a non fast forward | Both required rejected-summary prefixes. |
| 6 | a ref the remote itself declines is rejected | Hook, protected-branch and other rejection summaries. |
| 7 | a push that printed no ref line is read from its error text | Authentication, connectivity, repository and fetch-only local-reference classifications. |
| 8 | a denied permission is told apart from a failed authentication | All three permission sentences, authentication/publickey text, and permission precedence. |
| 9 | a push that ran out of time is a timeout | Timeout overrides both success output and authentication text. |
| 10 | output it cannot read is unknown and never counts as pushed | Empty, malformed, other-ref, unknown-flag, Buffer, null and object output; unknown matching flag does not fall through to stderr. |
| 11 | mission.deliver pushes the integration commit and the Mission waits to be merged | Real RPC delivery, exact remote commit, consumed approval, both destination audits, pushed transition, untouched remote/local main; merge.verifySignatures true does not block remote delivery. |
| 12 | the push sets no upstream and sends no tag and runs no repository hook | Enables followTags, creates an annotated tag, installs a rejecting pre-push hook; confirms success without tags or branch configuration and checks the tracking-ref update. |
| 13 | mission.deliver returns to finalization when the remote target moved since finalization | Advances real remote main, checks drift refusal and FINALIZING with granted approval and no remote integration ref. |
| 14 | mission.deliver returns to finalization when the counterpart appeared or vanished since finalization | Removes origin after remote finalization, or renames archive to origin after local finalization; checks target_remote_changed, FINALIZING and GRANTED. |
| 15 | mission.deliver stops with the failure word when the remote cannot be fetched and the approval stays usable | Points origin to a nonexistent temporary repository, checks repository failure and preserved state, restores origin and successfully retries. |
| 16 | mission.deliver stops with push_failed when the remote declines and the same approval delivers afterwards | Real pre-receive rejection; checks exact audit/refusal, missing destination ref and granted approval; removes only that hook and consumes the same approval on retry. |
| 17 | mission.deliver stops when the remote branch has other commits and forces nothing | Pushes a divergent real commit to the destination, then checks non_fast_forward, preserved remote commit and granted approval. |
| 18 | mission.deliver completes without a push when the remote target already holds the integration commit | Pushes integration to remote main before finalization; verifies COMPLETED / up_to_date, no integration ref or started audit, and unchanged local main. |
| 19 | a delivery repeated after an interrupted one pushes the same commit again and settles | Pre-populates the destination while leaving the Mission ready; delivery recognizes the up-to-date ref and settles pushed. |
| 20 | a repository with another remote but no counterpart is delivered locally | Detaches HEAD, unsets upstream, renames origin to archive before finalization; local fast-forward succeeds and mirror main/integration refs are untouched. |
| 21 | nothing git printed leaves a failed delivery but the failure word | A rejecting hook prints a plain marker; checks the refusal classification and excludes marker/address from RPC, every audit row and captured console arguments. |
| 22 | the pending item of a failed push names the failure word and says the approval can be used again | Persists stop rows; checks both reason sentences, retry safety and shape-based future/invalid failure handling. |
| 23 | a stop reason this build does not know is not shown | A future stop reason retains the ordinary delivery_approved item. |
| 24 | a Mission that waits to be merged shows where its branch was pushed and can only be canceled | First assertion checks membership; persists consumed approval, new status and consumption audit; verifies sole item, timestamp, destination, short commit, cancel-only action and missing-audit-field fallback. |
| 25 | the pending item of a delivery approval says that the delivery is a push when the target has a remote counterpart | Pending and granted remote approvals name the push and tracking ref; local pending/granted sentences remain exactly their old text. |
| 26 | a second Mission on the same repository and target cannot start while the first waits to be merged | First assertion checks membership; creates two planned Missions, persists the first waiting state and verifies desktop start refusal, heldBy, unchanged second status and audits. |

The only changed existing unit files are lifecycle.test.ts (the two rows) and mission-deliver-refusals.test.ts (removed remote case/mock and renamed the specified title, adjusted count from three stops to two). mission-deliver-rpc.test-support.ts required no changes. All added DB tests import OrchestrationDb as a value. No new unit test uses a timer, polling or waitFor.

## E2E and delivery state

mission-integration.spec.ts removes remote: keep, the remote-specific stop and origin-removal step, and remoteTarget plus its comment. Its two-key integration-object assertion and local checked-out refusal/detach/delivery path remain. No test under tests/e2e contains remote: keep.

The new POSIX-only mission-remote-delivery.spec.ts uses the private mirror and the same two Tasks, acceptance command, worker hold, verification/integration and path options as M4-2b. After setting the dependent scenario and releasing Workers it polls only for READY_FOR_APPROVAL, checks ready.targetRef, grants approval, rejects delivery through a mirror hook, checks the preserved approval and pending failure, removes the hook, delivers with the same approval, verifies all local/remote refs and no upstream configuration, checks the sole waiting item and visible Awaiting merge status, then cancels and confirms the mirror branch remains. Its first refused-delivery assertion inspects the validated raw desktop IPC envelope because the existing desktopCall helper drops error data. This preserves the same desktop transport and mutation contract. No helper changed.

Neither E2E spec was run in the sandbox. Host verification must run every Mission spec, including the specified built-application red check using main's mission-deliver.ts. No PR, deployment, remote checkout operation or commit is performed by this attempt; the launcher owns the commit and the verifier owns independent acceptance.

## Limits retained from the brief

- Approval is bound to the completion report, not the remote address or destination. The push uses the repository's configuration at that moment, including pushurl. The approval text names the tracking ref, while the approval remains bound to the report alone.
- The repository's pre-push hook does not run. A successful push updates the pushed branch's remote-tracking ref locally; branch.* configuration is not written.
- Each push has 120 seconds. A push that reaches the remote while its answer is lost is reported as failed; the same approval can retry, find the destination up to date and settle. Only the kernel's lock-contention retry exists.
- Canceling AWAITING_MERGE leaves the remote integration branch. Until REMOTE-3 there is no automatic exit or merge readback; until REMOTE-2b there is no PR. Pause/block/fail/cancel remain available. The waiting Mission occupies its repository and target branch.
- Unrecognized failures are unknown; denied permission recognizes only the specified GitHub wording. Only a fixed word leaves the Git boundary.
- If the remote target already holds the integration commit, delivery completes without fast-forwarding the local branch of that name. Local synchronization belongs to REMOTE-3.
- A build older than this Task cannot read a database containing AWAITING_MERGE. No schema step was taken, per the brief's unreleased-build premise and unconstrained text column.
- Delivery still holds only a process-local lock. There is no persistent lock or outbox effect, and remote write/settlement are not an atomic cross-system operation.

## Differences and review boundary

No product-scope deviation. The existing delivery test-support file, approval contract/store/check, prohibited subsystems and governing files outside the one glossary line are unchanged. Three focused delivery product files (140 lines total) and one pending-reader file (28 lines) keep the change below all new-file caps. The implementation and tests were authored locally without other models or services. A self-review traced the push source, refspec, output containment, transaction order, state-list consumers and E2E refusal transport. This is preparation for the verifier, not independent acceptance.

## Files changed

- `.axiom-work/reports/REMOTE-2a-1.md`
- `docs/GLOSSARY.md`
- `docs/reference/control-plane.md`
- `docs/reference/orca-mapping.md`
- `src/main/axiom/approval/delivery-consumption.ts`
- `src/main/axiom/delivery/delivery-push-answer.test.ts`
- `src/main/axiom/delivery/delivery-push-answer.ts`
- `src/main/axiom/delivery/delivery-push.ts`
- `src/main/axiom/delivery/delivery-write.ts`
- `src/main/axiom/delivery/mission-deliver-refusals.test.ts`
- `src/main/axiom/delivery/mission-deliver-remote.test.ts`
- `src/main/axiom/delivery/mission-deliver.ts`
- `src/main/axiom/delivery/remote-delivery.test-support.ts`
- `src/main/axiom/delivery/remote-delivery.ts`
- `src/main/axiom/mission-controller/mission-start-awaiting-merge.test.ts`
- `src/main/axiom/mission-controller/mission-start-guard.ts`
- `src/main/axiom/read-models/awaiting-merge.ts`
- `src/main/axiom/read-models/delivery-remote-reads.test.ts`
- `src/main/axiom/read-models/delivery-stop.ts`
- `src/main/axiom/read-models/mission-pending.ts`
- `src/renderer/src/i18n/en-runtime-required.json`
- `src/renderer/src/i18n/locales/en.json`
- `src/renderer/src/i18n/locales/zh.json`
- `src/shared/axiom-contract/awaiting-merge.test.ts`
- `src/shared/axiom-contract/lifecycle.test.ts`
- `src/shared/axiom-contract/lifecycle.ts`
- `src/shared/axiom-contract/stage-labels.ts`
- `tests/e2e/mission-integration.spec.ts`
- `tests/e2e/mission-remote-delivery.spec.ts`

## Documentation ledger

Every added or corrected nonblank document line is reproduced below with its resulting line number; untouched sentences and headings remain as before. The original holding-rule paragraph is unchanged.

`docs/GLOSSARY.md:86`

> READY_FOR_APPROVAL → AWAITING_MERGE → COMPLETED（有远端：集成分支已推到远端，等人在托管平台上合并；D92 d、j）

`docs/reference/control-plane.md:548`

> REMOTE-2a 已接上交付前的再次抓取与推集成分支，见 Remote delivery 小节；REMOTE-1a 本身不 push、不建 PR、不改报告、CLI、renderer 或内核，不在规划或执行中 fetch，也不把远端提交合入集成分支（REMOTE-5）。

`docs/reference/control-plane.md:631`

> 通过后读取本机 repository 路径与集成头，先核对集成头是否等于报告记录，再解析远端对应分支。REMOTE-2a 起 `remote_configured` 停止已移除：没有对应分支且收尾未记 targetRef 才走本地路径，读取目标头（rev-parse --verify --quiet refs/heads/<targetBranch>^{commit}，退出码 1 表示不存在）；其它读取错误返回 `delivery_unavailable {missionId, approvalId, reason:'git_unreadable'}`。本地三种停止依次是 `integration_head_unexpected`、目标检查和无需移动检查之后的 `signature_verification_required`、意图落库后分支 CAS 返回的 `target_checked_out`；前两种不调用分支写入函数，检出停止只读引用后拒绝写。

`docs/reference/control-plane.md:633`

> 每次停止经 `MissionController.settleDelivery` 事务写一条共用事件名 `mission.delivery_stopped`：actor=MissionController、objectKind=mission、objectId=missionId、before=null、after={approvalId, reason, targetBranch, via, worktreePath?}，提交后抛 `delivery_stopped {missionId, approvalId, reason, targetBranch, worktreePath?}`。Mission 仍 READY_FOR_APPROVAL、Approval 仍 GRANTED。pending 在该 Approval 的 grant 之后存在停止事件时显示最新一条：kind=mission、reason=delivery_stopped、blocking=true、唯一 action=axiom.mission.cancel、since=停止时间；否则保持原 delivery_approved 项。summary 给目标分支及原因：签名要求与无签名的集成提交；集成分支偏离记录；或检出它的工作树路径。人检查集成分支 / 仓库设置；检出的分支须先在相应工作树释放，再用同一 Approval 交付。手工合并也改变目标头，会触发下一段的重新收尾与批准。

`docs/reference/control-plane.md:647`

> 限制：本地路径不使用远端；仓库另有 remote 而目标没有对应分支也可本地交付，远端路径见 REMOTE-2a，PR 仍未实现。不移动检出的目标分支（main 通常正被检出）；Git 不把 rebase / bisect 中的分支报告为 checked out，读取后才发生的 checkout 也无法阻止本次移动。手工合入到 integrationHead 仍须第二次收尾和 Approval（是否直接完成待 Henry）。不实现 started 后崩溃的恢复：同 request id 的未完成调用重试由既有收据机制报 operation_unknown；进程内集合不跨进程。到期、失效、取消遗留的 GRANTED 保持原态，新增出边待 Henry；没有 timer / sweep / effect 自动过期或交付，restart recovery 不认识交付（ARCHITECTURE §16.1，M4-4）。拒绝没有收据，相同 request id 重试会重做并再次记录停止。旧严格 Approval 合同拒绝含两个新增字段的消费行。完成不清理任何工作树、分支或引用。不写第二份报告：已有报告的 commits.integrationHead 就是快进的最终提交，事实留在消费 Approval 与审计（验证者本 Task 的决定，报 Henry；计划中的旧说明由 planner 合入时改）。delivery_approved / delivery_stopped 暂是普通文本 reason，只有 cancel，交付按钮等 M4-11。

`docs/reference/control-plane.md:649`

> ### Remote delivery（REMOTE-2a）

`docs/reference/control-plane.md:651`

> 交付先通过原 ApprovalGateway 检查、读取 repository 与集成头，并核对 ready.integrationHead。随后 resolveTargetRemote：无对应分支且记录无 targetRef，走上述本地路径；对应分支的 ref 等于记录的 targetRef，走远端路径；其它情况（出现、消失或换 ref）以 `target_remote_changed` 退回 FINALIZING，拒绝 delivery_inputs_changed。解析或抓取之后的本地读取抛 integration_base_unavailable 时，这里转为 delivery_unavailable / git_unreadable，不带原错误。

`docs/reference/control-plane.md:653`

> 远端路径按序：① fetchTargetRemote 再取目标那一条，失败以 target_remote_unavailable 停止（沿用七个 fetch failure 词）；缺失以 target_branch_not_found 退回收尾，提交不等于 ready.targetHead 以 target_branch_moved 退回。② 目标已等于集成头则直接 up_to_date、消费批准并 COMPLETED，不推送、不快进本地同名分支。③ 先记 mission.delivery_started，after 在原字段外带 remote 与 branch（目的分支短名 axiom/integration/<missionId>）。④ 推送并读取逐 ref 答复。⑤ 成功在一个 controller 写事务消费 Approval（outcome=pushed，approval.consumed.after 带 remote、branch），READY_FOR_APPROVAL → AWAITING_MERGE，reason=pushed；失败记 mission.delivery_stopped，拒绝 delivery_stopped / push_failed，after 与 refusal.data 都带 failure，Mission 仍 READY_FOR_APPROVAL，Approval 仍 GRANTED 可再用。远端路径不读取 merge.verifySignatures，合并在托管平台发生。

`docs/reference/control-plane.md:655`

> 唯一推送命令为 `git <withHooklessGit hooks> -c push.followTags=false push --porcelain --no-recurse-submodules -- <remote> <approved commit>:refs/heads/axiom/integration/<missionId>`。source 是本次已核对的提交 id，不是分支名；destination 为 integrationHeadRef 的完整引用。withHooklessGit：timeout 120 000 ms、confine false；gitExecFileAsync 由 retryOnGitLockContention 包住，锁竞争只能重复这一个幂等命令。内核关闭交互提示，不运行仓库 pre-push hook；不强推、不设上游、不带标签、不递归子模块、不推其它引用、不删或改名任何远端引用。

`docs/reference/control-plane.md:657`

> 纯函数 deliveryPushAnswer 只读字符串（Buffer 与其它值按空文本），先判超时，再找 stdout 第二个 tab 字段以冒号加目的完整 ref 结尾的三字段行。标记 `*`、`=`、空格才算 pushed，退出码 0 本身不是证据；`!` 按下表判断，其它标记直接 unknown。没有匹配行才读 stderr：先判权限，再用 fetchFailureDetail 的三类；reference_lock、local_reference 与未识别文本都为 unknown。

`docs/reference/control-plane.md:659`

> | failure | 识别方式 |

`docs/reference/control-plane.md:660`

> |---|---|

`docs/reference/control-plane.md:661`

> | `timeout` | GitCommandTimeoutError；即使已有成功 ref 行也优先。 |

`docs/reference/control-plane.md:662`

> | `non_fast_forward` | `!` 行 summary 以 `[rejected] (non-fast-forward)` 或 `[rejected] (fetch first)` 开头。 |

`docs/reference/control-plane.md:663`

> | `rejected` | 其它 `!`，包括服务端 hook、保护分支与名称冲突。 |

`docs/reference/control-plane.md:664`

> | `permission` | 无 ref 行；GitHub 的 `remote: Permission to … denied to ….`、`ERROR: Permission to … denied to ….` 或只读 key 句子。 |

`docs/reference/control-plane.md:665`

> | `authentication` | 无 ref 行且未命中 permission；fetchFailureDetail 的认证失败或 publickey 拒绝。 |

`docs/reference/control-plane.md:666`

> | `unreachable` | 同上，解析主机失败、连接失败、连接超时等网络措辞。 |

`docs/reference/control-plane.md:667`

> | `repository` | 同上，仓库不存在或不是 Git 仓库的措辞。 |

`docs/reference/control-plane.md:668`

> | `unknown` | 其它标记、不可读文本、空输出、未知失败、只在 fetch 中有意义的本地引用错误。 |

`docs/reference/control-plane.md:670`

> pushDelivery 的 catch 截住 git 原错误与 stdout / stderr；只让固定词离开，不把输出、地址、cause 送进错误、审计、日志或 RPC。失败的待处理项按形状接收 failure（小写字母与下划线，最多 40 字符，其余 unknown），target_remote_unavailable 说明取不到对应分支、远端可达后可再用同一批准，push_failed 说明未确认推送、同一批准重试安全。批准前的 pending / granted 句子在 ready 有 targetRef 时说明交付会推集成分支，并列出该 tracking ref；本地两句话不变。

`docs/reference/control-plane.md:672`

> AWAITING_MERGE 非终态：合同允许 COMPLETED、PAUSED、BLOCKED、FAILED、CANCELED，PAUSED / BLOCKED 可恢复到它；占用 repository 与 targetBranch，第二个 Mission 无法开始。待处理视图有一个 blocking 的 awaiting_merge，since 为批准的 executedAt，唯一 action 为 axiom.mission.cancel；句子说明分支已推、等人在托管平台合并，消费审计完整时列出 remote/branch 与提交前七位，旧审计缺字段时仍给普通句子。REMOTE-3 前没有自动离开它的路径，实际只能暂停、阻塞、失败或取消；REMOTE-2b 前不开 PR。

`docs/reference/control-plane.md:674`

> 限制：批准仍只绑定完成报告，不绑定远端地址或目的地，推送采用当时的仓库配置（包括 pushurl）；批准文案虽列出 tracking ref，批准本身仍只绑定报告。仓库 pre-push 不运行；成功推送会写用户仓库内该分支的 remote-tracking ref，但不写 branch.*。推送每次限时 120 秒；已到远端而答复丢失显示失败，再交付时同提交成为 up to date 并结算。取消等待合并的 Mission 保留远端分支。远端目标已持有集成提交时直接完成，本地同名分支不快进（REMOTE-3）。未知失败为 unknown，权限拒绝只认识 GitHub 措辞。旧 build 读不了包含新状态的数据库；status 为无 CHECK 的文本列且旧版未发布，本次不加 schema 步骤。交付仍只有进程内锁，没有 outbox 或持久锁，写远端与记账间的崩溃仍靠后续交付重试。

`docs/reference/control-plane.md:728`

> REMOTE-2a 起，`AWAITING_MERGE` 同样占用仓库与目标分支。

`docs/reference/orca-mapping.md:206`

> | `axiom.mission.deliver` | missionId、approvalId（严格对象，无 resolver） | M4-8a / REMOTE-2a：校验最新 GRANTED / 报告 / 到期与集成头；无对应远端时本地 CAS 快进并 COMPLETED；有对应远端时重取目标，变化则 FINALIZING，否则只推批准提交、消费 Approval 并 AWAITING_MERGE（目标已是集成提交则 up_to_date / COMPLETED） | M | 已注册 / 已实现；desktop_only；无 CLI / MCP |

## Eight-file red check

Executed the five new files after saving exact bytes and writing `git show main:<path>` into lifecycle.ts, stage-labels.ts, mission-start-guard.ts, mission-deliver.ts, delivery-write.ts, delivery-consumption.ts, delivery-stop.ts and mission-pending.ts. No typecheck ran on that tree. A `finally` block restored all eight files byte for byte, leaving new files, tests, glossary and locale entries in place. JSON result: **18 failed, 8 passed, 26 total**. Every failure is an AssertionError; no TypeError, ReferenceError, load error or timeout. The eight controls (4–10 and 23) passed. Initial test-first execution had already shown the same 18 missing-behavior failures; the pure parser was first tested with an unknown-only stub (6 failures and 1 pass).

| Red title | Failure at the expectation |
|---|---|
| the pending item of a failed push names the failure word and says the approval can be used again | AssertionError: expected 'delivery_approved' to be 'delivery_stopped' // Object.is equality |
| a Mission that waits to be merged shows where its branch was pushed and can only be canceled | AssertionError: expected [ 'DRAFT', 'ANALYZING', …(11) ] to include 'AWAITING_MERGE' |
| the pending item of a delivery approval says that the delivery is a push when the target has a remote counterpart | AssertionError: expected 'Delivery to main: integration ac48e00…' to contain 'pushes the integration branch to the …' |
| mission.deliver pushes the integration commit and the Mission waits to be merged | AssertionError: expected false to be true // Object.is equality |
| the push sets no upstream and sends no tag and runs no repository hook | AssertionError: expected false to be true // Object.is equality |
| mission.deliver returns to finalization when the remote target moved since finalization | AssertionError: expected 'delivery_stopped' to be 'delivery_inputs_changed' // Object.is equality |
| mission.deliver returns to finalization when the counterpart appeared or vanished since finalization | AssertionError: expected true to be false // Object.is equality |
| mission.deliver stops with the failure word when the remote cannot be fetched and the approval stays usable | AssertionError: expected { …(4) } to match object { …(2) } |
| mission.deliver stops with push_failed when the remote declines and the same approval delivers afterwards | AssertionError: expected { …(4) } to deeply equal { …(5) } |
| mission.deliver stops when the remote branch has other commits and forces nothing | AssertionError: expected { …(4) } to match object { reason: 'push_failed', …(1) } |
| mission.deliver completes without a push when the remote target already holds the integration commit | AssertionError: expected false to be true // Object.is equality |
| a delivery repeated after an interrupted one pushes the same commit again and settles | AssertionError: expected false to be true // Object.is equality |
| a repository with another remote but no counterpart is delivered locally | AssertionError: expected false to be true // Object.is equality |
| nothing git printed leaves a failed delivery but the failure word | AssertionError: expected { …(4) } to match object { reason: 'push_failed', …(1) } |
| a second Mission on the same repository and target cannot start while the first waits to be merged | AssertionError: expected [ 'DRAFT', 'ANALYZING', …(11) ] to include 'AWAITING_MERGE' |
| a Mission can wait to be merged after its delivery approval and then complete | AssertionError: expected false to be true // Object.is equality |
| a Mission that waits to be merged can be paused blocked failed and canceled like any unfinished one | AssertionError: expected [ 'DRAFT', 'ANALYZING', …(11) ] to include 'AWAITING_MERGE' |
| the status that waits to be merged has a label in both languages | AssertionError: expected undefined to deeply equal { en: 'Awaiting merge', zh: '待合并' } |

## Commands and results

All toolchain commands use this worktree's installed dependencies, with `source "$HOME/.nvm/nvm.sh"` and `nvm use 24` selecting Node 24.21.0 / pnpm 12.14.0. No install, add, remove or rebuild command ran. Git network operations occurred only inside the tests' OS-temporary repositories; this checkout's remotes were never queried, fetched or pushed.

| Command / check | Result |
|---|---|
| `pnpm exec oxfmt <22 changed/new TypeScript files>` (explicit lists, repeated only for later edits) | Ran and retained formatter output. No Markdown/JSON formatter, no repository-wide format. |
| `node config/scripts/generate-runtime-required-english-catalog.mjs` | Exit 0; 2248 of 17417 entries required, two old harmless extra entries retained. Also exercised in full lint. |
| `pnpm test <targets>` / `pnpm tc` / `pnpm run typecheck:e2e` | Each blocked at build:packages by tsx `listen EPERM`. Used the specified direct stages, without debugging/rebuilding packages. Initial invocation before selecting Node 24 also hit the pinned pnpm switch; selecting the installed Node fixed that environment choice. |
| `node config/scripts/run-vitest.mjs run --config config/vitest.config.ts <delivery folder, new reads/start tests, existing mission-lifecycle and waiting-on-stages, lifecycle and new status tests>` | Final post-red-restoration run: 11 files, 91 tests passed, exit 0. Logs `/tmp/remote-2a-restored-green.log`. The earlier focused failures (a missed table-row edit and timestamp fixture format) were corrected and rerun. |
| Same runner with all `targets:` from `.axiom-work/briefs/REMOTE-2a.verify` | 638 files passed, 2 files failed, 1 skipped; 5258 tests passed, 4 failed, 7 skipped. All failures are the four existing Unix-socket tests listed below, each `listen EPERM`. New Task tests and remaining existing targets passed. Log `/tmp/remote-2a-bun-targets.log`. |
| `bash .axiom-work/scripts/ci-axiom-unit.sh` | Node CI step: 395 files passed; 2987 tests passed, 1 skipped; exit 0. Log `/tmp/remote-2a-node-ci.log`. It uses the unchanged CI command, checks native modules and does not rebuild. |
| Eight-file main substitution with the five new test files, JSON reporter | Expected exit 1: 18 assertion failures and 8 passing controls. All eight files restored exactly in finally. Logs `/tmp/remote-2a-red-final.log` and `/tmp/remote-2a-red-results.json`. |
| `node config/scripts/run-typecheck-projects-in-parallel.mjs` ×3 after fixes | All three runs exit 0: node, cli, web and loose-project stages clean (18336, 3210, 15803 and 34 files respectively). Logs `/tmp/remote-2a-tc-clean-1.log`, `-2.log`, `-3.log`. The first exploratory compiler run found the reader's Mission timestamp type plus three test-fixture typing errors; all fixed before the three clean passes. |
| `pnpm run check:code-quality:changed` | Exit 0; all seven check groups report zero new findings across 22 TypeScript files. An earlier prefer-ternary test finding was fixed, formatted and rechecked. Final log `/tmp/remote-2a-quality-submission.log`. |
| `pnpm lint` | Passed, including anti-slop, quality audits, ratchets, RPC catalog and localization checks. Existing docs-site warnings are unrelated. Logs `/tmp/remote-2a-lint-final.log`; a final repeat on the exact E2E-envelope revision is recorded below. |
| `node config/scripts/run-e2e-typecheck.mjs` | Existing diagnostics: 221 under tests plus 5 in imported mobile code, no diagnostic in any changed file. This compiler stage exits 1 because it reports grandfathered errors. Log `/tmp/remote-2a-e2e-direct-final.log`. |
| `check-e2e-typecheck-ratchet.mjs` exported main against that captured compiler output | No growth: 221 tests errors vs baseline 222. Exit 1 solely because unchanged `tests/e2e/relay-region-correction.unit.test.ts` has 0 now vs baseline 1 and the checker demands pruning. Config/baseline edits are forbidden here, so no pruning. Log `/tmp/remote-2a-e2e-ratchet.log`. |
| `python3 -I .axiom-work/scripts/union-sidecar-check.py "$PWD"` | Exit 0: `retired 31`; `ran 3383 skipped 995 failed 0 unique 4409`. Log `/tmp/remote-2a-union.log`. |
| `python3 .axiom-work/scripts/upstream3-seam-check.py` | Exit 0: 137 touchpoints from main, 0 dropped. Also rerun by the Task sidecar. |
| `git diff --check main` | Exit 0 under the temporary index. |
| Byte comparison of the two locale files, runtime catalog and glossary with main after removing each added line | All four are byte-for-byte identical outside their single authorized additions. |
| Mission E2E specs / packaged-application red check | Not run in the sandbox, as instructed. Required on the verifier's host. |

The broad Bun-target failures are all existing socket listeners, with stack traces at `UnixSocketTransport.start`:

1. `src/main/runtime/orchestration-message-delivery-identity.test.ts`: `keeps the built CLI count and Delivery output aligned with isolated SQLite state` — listen EPERM.
2. `src/main/runtime/orchestration-cli-subprocess.test.ts`: `emits newline-flushed JSON keepalives to stderr while waiting` — listen EPERM.
3. Same file: `validates reset scopes against an isolated runtime through the built CLI` — listen EPERM.
4. Same file: `creates a late dependent as ready through the built CLI and runtime` — listen EPERM.

These failures were left unchanged, as the brief requires. Their host rerun and every Mission E2E remain necessary for final acceptance. The E2E ratchet's stale entry is the only other check needing host/verifier handling; its count decreased, and neither changed spec has a type error.

Temporary Git index details: `git add --intent-to-add` against the assigned checkout was refused with index.lock Operation not permitted. `/tmp/remote-2a-git-env.sh` points GIT_INDEX_FILE and GIT_OBJECT_DIRECTORY to an OS-temporary directory and GIT_ALTERNATE_OBJECT_DIRECTORIES to this checkout's .git/objects. The index is seeded with main and all new files registered. Only Git-based static/quality checks inherit those variables; no test run does. The real index is untouched, so the launcher must add the new files when committing.

## Task sidecar and scope result

Ran every `extra:` assertion of `.axiom-work/briefs/REMOTE-2a.verify` individually through Bash with the temporary index, checking every exit code. Result: **142 assertions, failed 0** (`/tmp/remote-2a-sidecar.log`). That run includes a second clean earlier-task union (3383 assertions, failed 0) and seam check (137 touchpoints, 0 dropped). Scope, all literal/title checks, forbidden-pattern checks, one-push placement, preserved headings, and every added/removed-line cap pass. New delivery product files total 140 lines (cap 260), new reader 28 (cap 60), new E2E spec 141 (cap 220). `git diff --check main` remains clean.

Delivery state: changes remain in the assigned worktree on `axiom/attempt/REMOTE-2a/1`, ready for the launcher's commit and verifier's independent review. M4 / REMOTE-2a final acceptance remains pending host wrappers, the four sandbox-blocked Unix-socket tests, all Mission E2E specs and the packaged-app red check. This attempt does not self-promote or mark the milestone complete.

Final repeat: `pnpm lint` on the exact submitted TypeScript tree exited 0 (`/tmp/remote-2a-lint-submission.log`), including runtime catalog, localization, process-host imports, sync-spawn ratchet and compatibility-boundary imports. No product or test changes followed that run; only this result was appended to the report.
