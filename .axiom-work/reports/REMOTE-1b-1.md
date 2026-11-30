# REMOTE-1b — Attempt 1

Delivery state: implementation on `axiom/attempt/REMOTE-1b/1`, prepared for the independent verifier. No merge, push, delivery, Mission completion, or host e2e acceptance is claimed. The launcher makes the commit. This report is the repository-visible handoff.

## Scope and execution

The supplied brief is the approved design and execution plan for the page half of the M4 remote-target work, following REMOTE-1a. PM outcome: ask before excluding local commits, expose fetch failure class, show the recorded remote start facts, and identify what finalization compared. Success is the twelve deliverables and their existing pins. GSD unit: REMOTE-1b only. Superpowers execution: test-first against existing public entry points, bounded production changes, formatter and checks, then explicit verifier handoff. Post-execution milestone decision remains with the verifier/planner; this Attempt does not complete M4.

The checkout was clean on the assigned Attempt branch. No second worktree, dependency change, model CLI/service, or delegated review was used. Only the scoped files changed. Runtime, git, audit writes, state machines, and start/finalization mutations are unchanged. Existing unit tests and support files were not edited. The new read key is additive and optional. Write scope remains a verification-time diff check, as with other CLI Attempts.

Plan executed: write the six regression files; observe red behavior; implement contract/read projection, start action, copy and facts; add locales and the single host scenario; update the two references; format TypeScript; run focused and broad checks; replay main product versions and restore them; record evidence and limits here.

## Changed files

- `docs/reference/control-plane.md`
- `docs/reference/orca-mapping.md`
- `src/main/axiom/read-models/finalization-reads.ts`
- `src/main/axiom/read-models/finalization-summary-remote.test.ts`
- `src/main/axiom/read-models/integration-reads.ts`
- `src/main/axiom/read-models/integration-remote-target.test.ts`
- `src/renderer/src/components/missions/MissionFinalization.tsx`
- `src/renderer/src/components/missions/MissionFinalizationTargetRef.test.tsx`
- `src/renderer/src/components/missions/MissionIntegration.tsx`
- `src/renderer/src/components/missions/MissionRemoteTarget.test.tsx`
- `src/renderer/src/components/missions/MissionRemoteTarget.tsx`
- `src/renderer/src/components/missions/finalization-copy.ts`
- `src/renderer/src/components/missions/mission-error-failure-word.test.ts`
- `src/renderer/src/components/missions/mission-error-text.ts`
- `src/renderer/src/components/missions/mission-start-acknowledgement.test.tsx`
- `src/renderer/src/components/missions/start-actions.ts`
- `src/renderer/src/components/missions/use-missions-page-controller.ts`
- `src/renderer/src/i18n/locales/en.json`
- `src/renderer/src/i18n/locales/zh.json`
- `src/shared/axiom-contract/integration-batch.ts`
- `tests/e2e/helpers/axiom-fixture-mission.ts`
- `tests/e2e/mission-remote-start.spec.ts`
- `.axiom-work/reports/REMOTE-1b-1.md` (this report).

## Start wiring

`createStartAction(mutate, confirmAction)` lives in `start-actions.ts`. It catches the first RPC failure inside the operation supplied to `mutate`. Only an `AxiomRpcError` with code `target_local_ahead` and zod-valid `remote`, `branch`, positive integer `ahead`, and non-negative integer `behind` is held in the local refusal object. Everything else is rethrown through the original path, including uncertain results whose request id must be retained.

The first call sends exactly `{ missionId }`, under the unchanged key `JSON.stringify(['start', { missionId, reason: 'User requested start from Mission Home' }])`. Catching the recognized refusal lets the existing mutation finish its page refresh and release its pending request before the action calls `confirmAction`. It produces neither a toast nor an inline error. The confirmation uses the existing single dialog and its refresh hold; no new effect, persistence, checkbox, or prediction is involved.

The dialog confirm invokes a second `mutate`, keyed by `JSON.stringify(['start', { missionId, acknowledgeLocalAhead: true }])`, sending exactly `{ missionId, acknowledgeLocalAhead: true }`. That operation does not catch refusals, so even another `target_local_ahead` is reported normally rather than reopening the dialog. A decline or Esc resolves the dialog false and sends nothing. `acknowledgeLocalAhead` occurs in only the new non-test renderer module.

Controller diff, line by line after formatting (250 physical lines, +5/-2):

- Line 16 imports `createStartAction` from `./start-actions`.
- Line 123 constructs `start` with the existing `mutate` and `confirmAction` functions.
- Line 129 checks `action === 'start'`.
- Line 130 invokes `start(params)` and returns from `missionAction`.
- Line 131 closes that branch.
- The old switch line `case 'start':` and its `axiomClient.startMission` return are removed (old lines 132–133). The name, parameter, selected-Mission guard, reason, and plan/pause/resume/cancel paths remain the same. The `policy-actions` import remains.

## Dialog examples

Both examples use remote `origin`, remote branch `main`, and `ahead=2`. The ahead-only example has `behind=0`; the diverged example has `behind=3`. Title equals confirm label, cancel label is separate, confirm variant is `default`, cancel variant is the existing `ghost`.

### English

Title/confirm: Start without local commits
Other button: Do not start

Ahead only:

> The local target branch has 2 commit(s) that origin/main does not have. This Mission starts from the remote branch: those commits are not part of it, and the local branch is not changed.

Ahead and behind:

> The local target branch has 2 commit(s) that origin/main does not have. This Mission starts from the remote branch: those commits are not part of it, and the local branch is not changed. origin/main also has 3 commit(s) that the local branch does not have.

### 中文

Title/confirm: 不带本地提交启动
Other button: 先不启动

Ahead only:

> 本地目标分支有 2 个提交不在 origin/main 上。这个 Mission 从远端分支启动：这些提交不进这个 Mission，本地分支也不会被改动。

Ahead and behind:

> 本地目标分支有 2 个提交不在 origin/main 上。这个 Mission 从远端分支启动：这些提交不进这个 Mission，本地分支也不会被改动。 origin/main 上还有 3 个提交是本地分支没有的。

## Failure word

`missionErrorText` preserves its existing non-RPC fallback, explicit message, validation-message ordering/deduplication, and reason fallback. The defensive data schema accepts `failure` only when it matches `^[a-z_]{1,40}$`; it does not depend on the refusal code. Missing/non-string values, empty text, whitespace/newlines, uppercase letters, digits, hyphens and overlong values leave the text unchanged. A valid value adds exactly one space and parentheses after the existing text.

Examples:

- `target_remote_unavailable: The remote target could not be fetched; check remote access and retry. (authentication)`
- `another_refusal: Explicit detail (reference_lock)`
- Invalid `failure: 'two words'`: `refused: The remote target could not be fetched; check remote access and retry.`

## Read model

`missionIntegration` still obtains its head from unmodified `recordedIntegrationHead`, and returns undefined when it has no recorded head. Otherwise it calls:

```ts
store.getLatestReadModelAudit({
  missionId,
  objectKind: 'mission',
  objectId: missionId,
  events: ['integration.base_created', 'integration.base_reused']
})
```

It safely parses `event?.after` with `z.object({ target: MissionRemoteTargetSchema })`. That nested plain object schema validates non-empty remote/branch, a Git object id and non-negative integer counts, and drops `ref`, `acknowledgedLocalAhead` and any other surplus key. A later base event without valid target clears the projection; it never falls back to an older valid target. Promotions do not replace the target, and another object/Mission is excluded by the query. There is one `listAuditEvents({ missionId })` call per projection, from the existing head read, no second list scan, SQL addition, store method or git read. `MissionResponseSchema` keeps the new key on the new reader; older readers strip it or omit it.

## Pending finalization sentences

Exact example output used by the tests (`targetBranch=main`, `targetRef=refs/remotes/origin/release`, target head is forty `1` characters, integration head forty `2` characters):

| Reason | With targetRef | Without targetRef |
|---|---|---|
| target_branch_moved | Target branch main compared with refs/remotes/origin/release at 1111111 is not contained in integration 2222222. | Target branch main at 1111111 is not contained in integration 2222222. |
| target_branch_not_found | The upstream branch of target main (refs/remotes/origin/release) was not found on the remote. Restore it on the remote or correct the upstream to retry finalization. | Local target branch main was not found. Restore the branch to retry finalization. |

Only `finalizationSummary` changed in its file. Both no-ref sentences and the other three reasons are byte-identical to main. Text is fixed English with only the record fields interpolated.

## Rendered examples from component tests

The Integration test renders `MissionIntegration`, not the new component directly. Its definition list has the following order:

| Label | Rendered value |
|---|---|
| Integration branch | axiom/integration/mission-1 |
| Recorded head | 2222222 (title: forty `2` characters) |
| Remote target | origin/release |
| Remote commit at start | 1111111 (title: forty `1` characters) |
| Local branch at start | 1 local commit(s) are not part of this Mission 2 commit(s) behind the remote branch; the Planner reads the local branch |

Below it: `No Task has reached integration yet.` Remote target uses `break-all font-mono`, commit uses `font-mono`, and the local facts use ordinary text. All four ahead/behind combinations are asserted, including same-commit. No new color or primitive was added.

The moved-target Finalization test renders `target_branch_moved` and `The target branch has commits the integration branch does not contain`, then:

| Label | Rendered value |
|---|---|
| Recorded | 2026-11-28T12:00:00Z |
| Target branch | main |
| Compared with | refs/remotes/origin/release |
| Target head | 1111111 (full id in title) |
| Integration head | 2222222 (full id in title) |

Below it: `The completion gate was not evaluated.` The missing-upstream test instead displays `The upstream branch of the target was not found on the remote`, the same ref, and `—` as target head. A record with no ref displays the old local-branch sentence and no extra fact. These are happy-dom renderings/assertions, not host Electron screenshots; the e2e spec attaches the requested host images when run.

## Locale additions

Twelve literal keys after `providerAccountCooldown` in each missions object, with literal English defaults in the product calls. Other locales were not changed.

| Key | English | 中文 |
|---|---|---|
| `startWithoutLocal` | Start without local commits | 不带本地提交启动 |
| `startLocalAhead` | The local target branch has {{ahead}} commit(s) that {{remote}}/{{branch}} does not have. This Mission starts from the remote branch: those commits are not part of it, and the local branch is not changed. | 本地目标分支有 {{ahead}} 个提交不在 {{remote}}/{{branch}} 上。这个 Mission 从远端分支启动：这些提交不进这个 Mission，本地分支也不会被改动。 |
| `startLocalBehind` | {{remote}}/{{branch}} also has {{behind}} commit(s) that the local branch does not have. | {{remote}}/{{branch}} 上还有 {{behind}} 个提交是本地分支没有的。 |
| `startKeepPlanned` | Do not start | 先不启动 |
| `remoteTarget` | Remote target | 远端目标 |
| `remoteTargetHead` | Remote commit at start | 启动时的远端提交 |
| `remoteTargetLocal` | Local branch at start | 启动时的本地分支 |
| `remoteTargetLocalSame` | At the same commit as the remote branch | 与远端分支在同一个提交 |
| `remoteTargetLocalAhead` | {{ahead}} local commit(s) are not part of this Mission | 有 {{ahead}} 个本地提交没有进这个 Mission |
| `remoteTargetLocalBehind` | {{behind}} commit(s) behind the remote branch; the Planner reads the local branch | 比远端分支落后 {{behind}} 个提交；Planner 读的是本地分支 |
| `finalizationTargetRef` | Compared with | 比较所用的引用 |
| `stopTargetUpstreamNotFound` | The upstream branch of the target was not found on the remote | 远端上找不到目标分支的上游分支 |

## Unit tests and proof

The following 28 titles are in six new files, with no existing unit test/support file edits. Every red title reaches an existing main entry point; no new value export is imported. DOM lookups use query APIs and the dialog is asserted present before its arguments are inspected. Deferred promises and `act` drive the hook; the six files have no timers or polling.

| # | File | Title | Setup and proof | Main replay |
|---|---|---|---|---|
| 1 | `mission-start-acknowledgement.test.tsx` | sends only the Mission id on the first start | Held first start, real hook and client; exact mission-id payload, existing request key and envelope id. | control |
| 2 | `mission-start-acknowledgement.test.tsx` | asks before starting without local commits and reports nothing | Valid ahead refusal; exact title, description, buttons/variants, busy dialog, no inline error or toast. | red |
| 3 | `mission-start-acknowledgement.test.tsx` | opens the dialog only after the page was read again | Hold the second mission.show reply; no dialog until release, read precedes dialog. | red |
| 4 | `mission-start-acknowledgement.test.tsx` | adds the behind sentence when the remote branch also moved | Valid ahead=2, behind=3; exact two sentences separated by one space. | red |
| 5 | `mission-start-acknowledgement.test.tsx` | sends the acknowledgement once after the person confirms | Hold the confirming call; only one acknowledged payload, distinct id/key, third read, refresh sends no further start. | red |
| 6 | `mission-start-acknowledgement.test.tsx` | declining sends nothing more and shows nothing | Resolve confirmation false; one start, still PLANNED, no error or toast. | red |
| 7 | `mission-start-acknowledgement.test.tsx` | a refused acknowledged start shows like any refusal | Second call also refuses with target_local_ahead; normal error/toast and reread, no second dialog. | red |
| 8 | `mission-start-acknowledgement.test.tsx` | unreadable local ahead data shows the refusal text | Invalid names/counts/missing behind; original refusal text is reported without dialog. | control |
| 9 | `mission-start-acknowledgement.test.tsx` | another start refusal keeps the existing report | Missing remote branch refusal keeps original text; transport uncertainty retains its request id on retry. | control |
| 10 | `mission-error-failure-word.test.ts` | a remote fetch refusal ends with its failure word in brackets | Authentication data from remote fetch refusal; suffix after original code/reason. | red |
| 11 | `mission-error-failure-word.test.ts` | a failure that is not one plain word leaves the text unchanged | Invalid failure types, empty/uppercase/digit/hyphen/whitespace/newline/overlong values; no suffix. | control |
| 12 | `mission-error-failure-word.test.ts` | the failure word does not depend on the refusal code | Different refusal code, explicit and validation messages; valid underscores and 40-character word append. | red |
| 13 | `MissionRemoteTarget.test.tsx` | shows the remote branch and the commit the Mission started from | Render MissionIntegration with recorded head distinct from remote head; branch, short/full remote id, fact order and class. | red |
| 14 | `MissionRemoteTarget.test.tsx` | words the local branch at start by its ahead and behind counts | Rerender all four count combinations; exact same/ahead/behind/combined text, ahead first. | red |
| 15 | `MissionRemoteTarget.test.tsx` | a Mission started from its local branch shows no remote facts | Local-only integration shape; recorded head remains and all remote facts absent. | control |
| 16 | `MissionFinalizationTargetRef.test.tsx` | shows the compared ref between the target branch and the target head | Stopped and ready records with ref; fact order, literal ref and monospace class. | red |
| 17 | `MissionFinalizationTargetRef.test.tsx` | a missing upstream reads as gone from the remote when a ref was compared | Missing upstream with ref and no target head; remote wording, no local wording, em dash. | red |
| 18 | `MissionFinalizationTargetRef.test.tsx` | a record without a compared ref keeps the local branch wording and no ref fact | Missing local branch without ref; old wording, no Compared with fact. | control |
| 19 | `integration-remote-target.test.ts` | the mission show carries the remote target of its latest base event | Two base events via pendingFixture; mission.show selects latest and MissionResponseSchema retains exact target. | red |
| 20 | `integration-remote-target.test.ts` | the remote target keeps neither the tracking ref nor the acknowledgement | Recorded ref and acknowledgement included in audit; exact five-field target and neither surplus key exposed. | red |
| 21 | `integration-remote-target.test.ts` | a promoted batch moves the head but keeps the remote target | Base then batch promotion; recorded head advances, target remains. | red |
| 22 | `integration-remote-target.test.ts` | a base event of another Mission leaves the remote target alone | Another Mission object then wrong object kind; target from correct Mission base remains. | red |
| 23 | `integration-remote-target.test.ts` | a later base event without a target clears the remote target | First assert valid projection, then later missing and malformed targets; each clears it. | red |
| 24 | `integration-remote-target.test.ts` | a malformed recorded target is left out | No head and multiple malformed payloads, then invalid head; omission/undefined without exception. | control |
| 25 | `integration-remote-target.test.ts` | the mission integration scans the audit list of the Mission once | Spy on listAuditEvents around one missionIntegration; exactly one call with missionId. | control |
| 26 | `finalization-summary-remote.test.ts` | a moved remote target names the ref it compared | Moved target with ref and two heads; exact English sentence names compared ref. | red |
| 27 | `finalization-summary-remote.test.ts` | a missing upstream says it is gone from the remote and what to do | Missing upstream with ref and no target head; exact remote restoration/correction advice. | red |
| 28 | `finalization-summary-remote.test.ts` | without a compared ref both target sentences stay as before | Both target reasons without ref; exact unchanged English sentences. | control |

## Red replay and verification results

Initial test-first run (before product edits): 19 assertion failures and 9 passing controls under Bun, with no load errors, TypeError, ReferenceError, or timeout. A subsequent green run exposed missing `_meta.runtimeId` in the new hook fixture success replies; compared with RuntimeRpcEnvelopeSchema and the existing controller test, corrected the fixture, and reran: 28/28 pass. The initial compiler also caught an overly broad `unknown` fixture audit target; narrowed it to the existing audit argument type. No production change was needed for either fixture correction. The web compiler also required an explicit `string[]` annotation on the new component’s initially empty local-text array; that annotation was added and formatted before the final clean compiler runs.

Final replay and completed check results are recorded below.

## E2E handoff

`manualStart?: boolean` is the helper's only new option and it only guards the existing start call; all other setup/cleanup stays the same (298 non-blank lines). The new 134-line POSIX spec uses the existing hidden app fixture, one T01 Task, a private local mirror, manualStart and held Workers. It makes one local empty commit with an independent identity/message, saves origin with `get-url`, and changes it to a nonexistent temp path. On the real page it asserts the scoped paragraph ends in `(repository)`, Mission PLANNED and no base events. It restores the URL, asserts both 1-commit origin/main sentences in the dialog and no inline paragraph, declines and rechecks unchanged state, then starts and confirms. It checks EXECUTING, exactly one base event with sha/target.head equal to remote.head and the full ref/counts/acknowledgement, the integration branch at that head and local main unmoved. It checks the three Integration facts and cancels the Mission. Only base events are compared. It attaches screenshots of the failed-start alert, confirmation and Integration facts.

The spec could not be run in this sandbox, per the brief. The verifier must run it and every other Mission spec, including REMOTE-1a and mission-home-task-list, on the host. With main's controller built in, its first expectation after the second Start click is dialog visibility, so that is the intended host red failure. No host result or screenshot inspection is claimed here.

## Documentation, exact edited text and lines

The following entries quote every added/corrected paragraph/row, including the new heading. No heading was renamed or removed; the subsection is directly before Completion report. Markdown was not formatted.

`docs/reference/control-plane.md:544`

> 收尾先照旧核对集成头与审计，然后解析并再次抓取。成功后以抓到提交为 targetHead 做原祖先检查；本地独有提交不阻塞，远端独有提交导致 `target_branch_moved`。显式上游缺失记录 `target_branch_not_found`；fallback 缺失回原本地路径。有对应分支的 ready、target_branch_moved、completion_gate_failed、上游缺失的 target_branch_not_found，以及记录事务改写的 integration_head_unexpected 都带可选 `targetRef`（非空完整 tracking ref）。早于解析的集成头拒绝与没有对应分支的记录不增加字段。CompletionReport 不改；Mission 的 integration 读模型由 REMOTE-1b 带出启动时记录的远端目标。

`docs/reference/control-plane.md:550`

> 已知限制：有 origin 时即便目标从未推送，origin 不可达也无法开始；无上游只试 origin。页面在 target_local_ahead 后由确认框发送 acknowledgement（REMOTE-1b，见下一节），CLI 的 mission start 仍不能发送。旧 build 不能读取带 targetRef 的严格记录。远端自己打印 git 的缺分支措辞会被当成缺分支。无对应分支的行为、调用参数与持久记录保持原样。

`docs/reference/control-plane.md:552`

> ### Remote target on the Mission page（REMOTE-1b）

`docs/reference/control-plane.md:554`

> Mission 页的 `start-actions.ts` 第一次仍只发 `{ missionId }`，不预判本地与远端的关系。只有 `target_local_ahead` 拒绝的 remote、branch、ahead、behind 通过 zod 校验时才接住它，不显示错误或 toast；等本次页面重读结束，再经原确认框询问本地独有提交不进 Mission、本地分支不变，behind 非零时再说明远端也有本地没有的提交。只有该框的确认按钮发送 `acknowledgeLocalAhead: true`，另有请求 key；取消或 Esc 不发送，不记住选择。无法读懂的拒绝与第二次调用的拒绝仍走原错误路径。

`docs/reference/control-plane.md:556`

> 拒绝仍显示 Control Plane 的英文 code 与 detail，不按 code 翻译。data.failure 是 1–40 个小写字母或下划线时，在原文末尾加空格与括号中的 failure 词，规则不依赖 code；不合格式就不加。开始抓取失败能看到类别；收尾抓取失败的记录仍只有 `finalization_unavailable`，不带类别。

`docs/reference/control-plane.md:558`

> `axiom.mission.show` 的可选 `integration.remoteTarget` 从本 Mission 最新的 `integration.base_created` / `integration.base_reused` 审计读取，按 objectKind=mission、objectId=missionId 过滤，用 `getLatestReadModelAudit`，不再扫一次整个审计表。`after.target` 以 `MissionRemoteTargetSchema` 解析，只保留 remote、branch、head、ahead、behind；晋升不遮掉它，较新的基线事件没有有效 target 就省略它，坏数据不抛出。它是最近一次开始时看到的远端提交，不是 recordedHead；已有集成分支被沿用时，两者可以不同。旧读模型缺这个键，旧版本的普通对象 schema 读者丢掉这个键。

`docs/reference/control-plane.md:560`

> `MissionRemoteTarget.tsx` 在 Integration 的 recordedHead 之后列三项：远端 remote/branch、启动时远端提交（七位，title 完整）、启动时本地分支的 ahead/behind；两者为零就说同一提交，ahead 在前、behind 在后，后者提醒 Planner 读本地分支。Finalization 有 `targetRef` 时在目标分支与目标头之间显示 Compared with，值原样；上游缺失的停止说明改说远端找不到上游，没有 ref 时保留原本地措辞。

`docs/reference/control-plane.md:562`

> Mission Home 的停止待处理项也以 targetRef 区分：`target_branch_moved` 的句子列出比较所用的 ref 与远端提交；`target_branch_not_found` 说目标的上游在远端不存在、列出 ref，并要求在远端恢复或纠正上游。没有 targetRef 的两句与另三个原因的句子保持原样。

`docs/reference/control-plane.md:564`

> 确认框的数字属于被拒绝的那次调用；确认会再次抓取，确认的是“本地提交不进来”，不是特定数量，Integration 显示实际记录的结果。远端事实只属于最近一次开始，运行中不刷新；REMOTE-1a 之前或无远端对应分支的 Mission 不显示。Planner 仍读本地，behind 非零时规划可能基于比启动点旧的代码。框内不写本地分支名；新文案只有 en/zh，其余五种语言回落英文。CLI、远端提交合入集成分支、push、PR 与交付不在此变更内。

`docs/reference/orca-mapping.md:202`

```text
| `axiom.mission.show` / `list`（M1 已注册） | missionId / 过滤、cursor | M2-10 MissionSummary 含 runId；reason 为最新同状态 mission.status 审计的 after.reason（无则省略）；M4-5a 仅 show 的响应可带 integration（集成分支与 recordedHead），REMOTE-1b 可带 remoteTarget（最近一次启动记录的远端目标）；M4-6a / M4-10 带 finalization 与报告引用，M4-7a 带最新 delivery approval | — | 已注册 / 已实现 |
```

## Limits

- Dialog numbers are from the refused call. Confirmation fetches again and starts from the remote head seen then; Integration shows what that start recorded.
- The acknowledgement covers the exclusion of local commits, not a particular count.
- Restarting on an existing integration branch shows the remote commit seen at that start; the reused integration branch need not stand on it yet.
- Remote facts describe the latest start and are not refreshed while the Mission runs.
- Missions started before REMOTE-1a or without a remote counterpart show no remote facts.
- In the remote-fetch paths the failure word is available for refused starts only. Failed finalization fetches still end in `finalization_unavailable` without a word; the generic formatter rule itself is code-independent.
- The CLI `mission start` still cannot send the acknowledgement.
- The Planner reads the local branch. With behind nonzero its plan may rely on older code than the Mission starts from.
- The five other locales show English for these new keys.
- The dialog does not name the local branch; it names the remote and remote branch.

## Differences from the brief

No product-scope or behavior deviations. Verification used the brief-authorized direct stages because the package-build wrappers could not open a local socket. The full target run has four existing socket-test failures; host e2e is intentionally unrun. The e2e ratchet has no growth but requests an out-of-scope baseline shrink. The temporary Git index fallback was required for later diff-based checks. These are the only verification/environment deviations; details are below. Independent review belongs to the verifier and was not replaced by another model call.

## Completed local checks

Toolchain: Node 24.21.0, pnpm 12.14.0, pinned Bun 1.4.3, Vitest 5.0.5, Git 2.54.0 (Apple Git-157). Commands use the worktree’s existing dependencies. Shell PATH was explicitly prefixed with `/Users/henry/.nvm/versions/node/v24.21.0/bin`; Corepack network access was disabled for pnpm calls. The default Node 20/Homebrew pnpm invocation initially failed switching to the pinned package manager; selecting the existing Node 24 toolchain resolved that without installation.

| Check / command | Result and evidence |
|---|---|
| `pnpm exec oxfmt <18 changed/new TypeScript files>` | Passed; subsequent edited test/component files were formatted again. No JSON or Markdown was formatted. |
| `pnpm test <six new files>` | Wrapper stopped in build:packages: tsx could not listen on its local pipe (`EPERM`). No build-step debugging or dependency operation attempted. |
| `node config/scripts/run-vitest.mjs run --config config/vitest.config.ts <six new files>` | Bun: 6 files, 28 tests passed after fixture corrections. `/tmp/remote-1b-focused-fixed.log`. |
| `node config/scripts/run-vitest.mjs run --config config/vitest.config.ts src/renderer/src/components/missions src/main/axiom` | Bun: 327 files passed; 2,470 tests passed, 1 existing test skipped. All existing Mission component and Axiom tests in this scope passed. `/tmp/remote-1b-bun-regression.log`. |
| `bash .axiom-work/scripts/ci-axiom-unit.sh` | CI’s exact Node command: 390 files passed; 2,958 tests passed, 1 existing test skipped. Includes the new tests and existing renderer/client/contracts/main tests. `/tmp/remote-1b-node-ci.log`. |
| `pnpm tc` | Wrapper blocked by the same build:packages tsx `listen EPERM`. |
| `node config/scripts/run-typecheck-projects-in-parallel.mjs` ×3 after corrections | Three clean runs, exit 0 each: node 18,326 files; web 15,803; CLI 3,210; process-host tests 34. `/tmp/remote-1b-tc-clean-1.log`, `-2.log`, `-3.log`. Earlier runs found and led to correction of the audit target annotation and empty text-array type noted above. |
| `pnpm run check:code-quality:changed` | Exit 0; 0 new findings across all seven categories over 18 TypeScript files, including React Doctor and design-system rules. Final run used the temporary Git environment. `/tmp/remote-1b-quality-final.log`. |
| `pnpm lint` | Exit 0, all stages through compatibility imports completed. Five pre-existing docs-site warnings in the first lint stage; no errors. The RPC parameter catalog and all three localization checks passed. `/tmp/remote-1b-lint.log`. |
| `pnpm run lint:design-system` | Report-only exit 1, 4,372 existing findings repository-wide, zero findings naming any touched file. `/tmp/remote-1b-design.log`. No baseline or style changes made to address unrelated findings. |
| `pnpm run typecheck:e2e` | Wrapper blocked by build:packages tsx `listen EPERM`. |
| `node config/scripts/run-e2e-typecheck.mjs` | 226 existing diagnostics overall, including 221 under tests; no diagnostic in either touched e2e file. `/tmp/remote-1b-e2e-typecheck.log`. |
| `pnpm run check:e2e-typecheck-ratchet` | No growth: 221 test diagnostics against 222 in the baseline. Exit 1 solely because `tests/e2e/relay-region-correction.unit.test.ts` now has 0 versus its baseline 1, so the ratchet asks to prune. Config/baseline edits are out of scope; left unchanged. This is at/under the task’s accepted ratchet. `/tmp/remote-1b-e2e-ratchet.log`. |
| `python3 .axiom-work/scripts/upstream3-seam-check.py` | 137 touchpoints from main, 0 dropped. `/tmp/remote-1b-seams.log`. |
| `python3 -I .axiom-work/scripts/union-sidecar-check.py "$PWD"` | `retired 28`; `ran 3286 skipped 958 failed 0 unique 4272`. `/tmp/remote-1b-union.log`. |
| Each non-union/non-seam assertion from REMOTE-1b.verify in its own bash process | 149 run, 0 failed; seam and union are recorded separately. Individual exits checked, including negated shell assertions. `/tmp/remote-1b-assertions.log`. |
| `git diff --check` | Passed. Scope and diff budgets also pass the sidecar assertions. |

CI Node command, as printed by the unchanged CI script:

```sh
ORCA_BACKGROUND_LAUNCH=1 pnpm exec vitest run --config config/vitest.config.ts \
  src/main/axiom src/shared/axiom-contract src/main/runtime/rpc/methods/axiom \
  src/main/runtime/orchestration/db/schema src/cli/specs src/cli/handlers/axiom \
  src/renderer/src/components/missions src/renderer/src/lib/axiom-client.test.ts \
  src/renderer/src/lib/axiom-client-policy.test.ts src/renderer/src/lib/missions-view.test.ts \
  tests/e2e/helpers/fixture-plan-proposal.unit.test.ts
```

The first intent-to-add for the nine new source/spec files succeeded. A later attempt to register this report failed with `.git/index.lock: Operation not permitted`. Subsequent diff-based checks used a fresh index and object directory under `/tmp`, initialized with `git read-tree HEAD` and all ten new files registered with `git add --intent-to-add`. `GIT_ALTERNATE_OBJECT_DIRECTORIES` references this checkout’s `.git/objects`. The local environment file is `/tmp/remote-1b-git-env`. Those three overrides were confined to diff/sidecar/changed-quality commands and were never passed to test or compiler runs. No commit or permanent Git workaround was made.

Measured budgets: controller 250 physical lines, +5/-2; integration read model 54 non-blank lines, +20/-6; MissionIntegration 128 non-blank lines, +4/-0; e2e helper 298 non-blank lines, +4/-1. New start action is 66 lines, remote component 60, e2e spec 134. Both locale changes are +13/-1 and end with the exact twelve keys (501 missions keys in each). All other file deltas are within their brief limits.

## Full sidecar target run and final replay

The full Bun command ran the exact `targets:` list from `.axiom-work/briefs/REMOTE-1b.verify`:

```sh
node config/scripts/run-vitest.mjs run --config config/vitest.config.ts \
  src/main/axiom src/shared/axiom-contract src/shared/rpc-contract \
  src/main/runtime/rpc/methods/axiom src/main/runtime/rpc/methods/orchestration \
  src/main/runtime/rpc/dispatcher-axiom-caller-authority.test.ts \
  src/main/runtime/rpc/dispatcher-axiom-session-coverage.test.ts \
  src/main/runtime/rpc/dispatcher-axiom-terminal-authority.test.ts \
  src/main/runtime/orchestration src/cli/handlers/axiom src/cli/axiom-verification.test.ts \
  src/renderer/src/components/missions src/renderer/src/lib/axiom-client.test.ts \
  src/renderer/src/lib/axiom-client-policy.test.ts src/renderer/src/i18n
```

Result: 633 files passed, 2 failed, 1 existing file skipped; 5,229 tests passed, 4 failed, 7 existing tests skipped. All four failures are the documented sandbox Unix-socket restriction (`Error: listen EPERM` from `UnixSocketTransport.start`), in unchanged existing tests:

- `src/main/runtime/orchestration-message-delivery-identity.test.ts`: `keeps the built CLI count and Delivery output aligned with isolated SQLite state`.
- `src/main/runtime/orchestration-cli-subprocess.test.ts`: `emits newline-flushed JSON keepalives to stderr while waiting`.
- The same file: `validates reset scopes against an isolated runtime through the built CLI`.
- The same file: `creates a late dependent as ready through the built CLI and runtime`.

They were left untouched, as instructed. Evidence: `/tmp/remote-1b-bun-sidecar-targets.log`. No failing test was disabled. The full REMOTE-1b `extra:` script also finished exit 0 with the temporary Git environment, including the union and seam checks, and found the report; `/tmp/remote-1b-sidecar.log`. Its separate per-assertion execution confirmed all 149 ordinary assertions independently.

For the final red replay, a Python driver saved the current eight changed product files in memory and under an OS temporary backup directory. For each exact path it ran `git show main:<path>` and wrote those bytes into the working tree. New product files, locale keys and all tests stayed in place. It ran, without type-checking, the six new tests using:

```sh
node config/scripts/run-vitest.mjs run --config config/vitest.config.ts \
  src/renderer/src/components/missions/mission-start-acknowledgement.test.tsx \
  src/renderer/src/components/missions/mission-error-failure-word.test.ts \
  src/renderer/src/components/missions/MissionRemoteTarget.test.tsx \
  src/renderer/src/components/missions/MissionFinalizationTargetRef.test.tsx \
  src/main/axiom/read-models/integration-remote-target.test.ts \
  src/main/axiom/read-models/finalization-summary-remote.test.ts \
  --reporter=json --outputFile=/tmp/remote-1b-red-replay.json
```

A `finally` block restored every saved file and compared bytes with the backup. No other check was reading the files during the replay, no Git reset/checkout/clean was used, and no Git environment overrides were passed to the runner. The result was exit 1 with exactly 19 assertion failures and 9 passing controls. All title identities were checked against the brief classification. No load error, TypeError, ReferenceError or timeout occurred. Evidence: `/tmp/remote-1b-red-replay.json`, `/tmp/remote-1b-red-replay.log`, `/tmp/remote-1b-red-replay-status.log`.

Each red title’s first failure on main:

| Title | First failure |
|---|---|
| the mission show carries the remote target of its latest base event | AssertionError: expected { …(4) } to match object { ok: true, result: { …(1) } } |
| the remote target keeps neither the tracking ref nor the acknowledgement | AssertionError: expected undefined to deeply equal { remote: 'origin', …(4) } |
| a promoted batch moves the head but keeps the remote target | AssertionError: expected { …(2) } to match object { …(2) } |
| a base event of another Mission leaves the remote target alone | AssertionError: expected { …(2) } to match object { …(2) } |
| a later base event without a target clears the remote target | AssertionError: expected undefined to deeply equal { remote: 'origin', …(4) } |
| a moved remote target names the ref it compared | AssertionError: expected 'Target branch main at 1111111 is not …' to be 'Target branch main compared with refs…' // Object.is equality |
| a missing upstream says it is gone from the remote and what to do | AssertionError: expected 'Local target branch main was not foun…' to be 'The upstream branch of target main (r…' // Object.is equality |
| asks before starting without local commits and reports nothing | AssertionError: expected "vi.fn()" to be called 1 times, but got 0 times |
| opens the dialog only after the page was read again | AssertionError: expected "vi.fn()" to be called 1 times, but got 0 times |
| adds the behind sentence when the remote branch also moved | AssertionError: expected "vi.fn()" to be called 1 times, but got 0 times |
| sends the acknowledgement once after the person confirms | AssertionError: expected "vi.fn()" to be called 1 times, but got 0 times |
| declining sends nothing more and shows nothing | AssertionError: expected "vi.fn()" to be called 1 times, but got 0 times |
| a refused acknowledged start shows like any refusal | AssertionError: expected "vi.fn()" to be called 1 times, but got 0 times |
| shows the compared ref between the target branch and the target head | AssertionError: expected undefined to be 'refs/remotes/origin/release' // Object.is equality |
| a missing upstream reads as gone from the remote when a ref was compared | AssertionError: expected null not to be null |
| a remote fetch refusal ends with its failure word in brackets | AssertionError: expected 'target_remote_unavailable: The remote…' to be 'target_remote_unavailable: The remote…' // Object.is equality |
| the failure word does not depend on the refusal code | AssertionError: expected 'another_refusal: Explicit detail' to be 'another_refusal: Explicit detail (ref…' // Object.is equality |
| shows the remote branch and the commit the Mission started from | AssertionError: expected undefined to be 'origin/release' // Object.is equality |
| words the local branch at start by its ahead and behind counts | AssertionError: expected undefined to be 'At the same commit as the remote bran…' // Object.is equality |

All nine controls in the earlier test table passed on the main replay. After restoration, the same six files were run again under Bun via `run-vitest.mjs` and under Node via `ORCA_BACKGROUND_LAUNCH=1 pnpm exec vitest run --config config/vitest.config.ts <the same six files>`: both passed 6 files / 28 tests. Evidence: `/tmp/remote-1b-final-bun.log` and `/tmp/remote-1b-final-node.log`.

## Final delivery state

The scoped implementation, tests, host e2e spec, bilingual copy, reference updates and this report are ready for independent verification. The branch and working tree are preserved for the launcher to commit. Local formatter, changed-code quality, full lint/localization, three clean compiler runs, focused tests under both runners, broad Axiom/Mission regression, sidecar assertions, prior pins and seam checks have been completed. The only full-target test failures are the four sandbox socket failures above; host e2e, visual inspection, wrapper reruns and acceptance remain the verifier’s work. No independent verification verdict, promoted Candidate, merge, PR, delivery or milestone completion is claimed by this Attempt.
