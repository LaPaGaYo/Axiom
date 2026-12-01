# Axiom 术语表（Glossary）V1

更新日期：2026-09-26
地位：**术语、角色名、枚举值、命名空间的唯一来源。** 其它文档（章程、架构、宪法、AGENTS.md、映射参考）引用本表；出现分歧以本表为准，修改枚举必须先改本表并记录 Decision。
仓库落位：`docs/GLOSSARY.md`。

---

## 1. 产品与命名

| 术语                                  | 定义                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Axiom**                             | 产品代号（D17 已确认）。桌面应用、CLI、RPC 前缀、分支前缀、数据目录都用它。                                                                                                                                                                                                                                                                                           |
| **Mission**                           | 顶层领域对象：用户想让 AI 团队完成的一个软件工程目标及其全部计划、任务、证据与治理记录。取代 V1 文档中的「Project」（D1）。一个 Mission 在 V1 绑定一个本地 Git repository，并对应一个 Orca Run。                                                                                                                                                                      |
| **repository / 仓库**                 | 用户的代码仓库。**不要**用「Project」指代它——Orca 里 `Project` 是仓库/provider 身份类型。                                                                                                                                                                                                                                                                             |
| **Control Plane / 控制平面**          | Axiom 的确定性权威核心（见 §2）。不使用「Mission Control」作为 UI 标签，避免与 macOS Mission Control 混淆。                                                                                                                                                                                                                                                           |
| **Execution Kernel / 执行内核**       | Orca 衍生运行时：终端、PTY、Git/worktree、Agent 会话、SSH/WSL、orchestration 原语。只回答「在哪里、以什么进程和工作区执行」。                                                                                                                                                                                                                                         |
| **RPC 命名空间**                      | `axiom.mission.*`、`axiom.goal.*`、`axiom.plan.*`、`axiom.task.*`、`axiom.attempt.*`、`axiom.verification.*`、`axiom.integration.*`、`axiom.approval.*`、`axiom.decision.*`、`axiom.artifact.*`、`axiom.message.*`、`axiom.policy.*`、`axiom.supervision.*`。不得使用 `project.*`（Orca 已占用）。                                                                                           |
| **CLI**                               | 二进制 `axiom`。M1 已交付：`axiom mission create\|show\|list\|start\|pause\|resume\|cancel`、`axiom mission goal propose\|activate\|show`、`axiom plan propose\|approve\|reject\|list\|show`、`axiom task list\|show\|cancel`；全部支持 `--json`，mutation 支持 `--retry-request`。`approval` / `attempt` 保留给后续里程碑；Worker 命令见 §5。                        |
| **分支命名（D6，含修正）**            | 集成基线 `axiom/integration/<missionId>`；Attempt 分支 `axiom/attempt/<taskId>/<seq>`（seq = 该 Task 的 Attempt 序号，由 Control Plane 递增；D6 原文的 `<attemptId>` 因 dispatch id 在 worktree 创建后才存在而改为序号，`attempt_bindings` 记录 `dispatch_id ↔ seq ↔ branch`）；集成临时分支 `axiom/integrating/<batchId>`；验证的临时分支 `axiom/verify/<runId>/<claim>`（验证的工作树交回内核时，由内核按它自己的规则连同工作树一起删除，Axiom 自己不删分支，M4-1c）；目标分支 = 用户指定（默认仓库默认分支）。 |
| **数据落位**                          | 权威状态：Orca `orchestration.db`（新增 Axiom side tables，迁移 v43 起；Axiom 自己的 schema 版本记在一行表 `axiom_schema`，SCHEMA-1）；证据/Artifact 内容：`<userData>/axiom/artifacts/<sha256>`（内容寻址，DB 只存引用与 hash，G4）。                                                                                                                                                                                             |
| **Controlled Acceptance Fixture**     | V1 演示与验收用的冻结仓库（D18）：固定 commit / Node / 包管理器版本，确定性离线检查，硬门槛见章程 §9；基线只经 fixture-version Decision 变更。v1 = 自建 FlowTask，`LaPaGaYo/flowtask-fixture` tag `fixture-v1`（commit `a6a8413`），manifest `fixture-manifest.v1.json`（D39、D42）。                                                                                 |
| **Blind External Validation Fixture** | M4 基本完成后独立选定的第二个仓库（D18）；盲测前不得用于调优 prompt、路由规则、Task 模板或验证策略；提供泛化证据。                                                                                                                                                                                                                                                    |
| **Fixture manifest**                  | 版本化的 fixture 描述：仓库 + commit、工具链版本、检查命令与时限、预置场景（deterministic failure / merge-only failure / Agent crash / retry / stale-completion）与预期结果；存为 Artifact。                                                                                                                                                                          |
| **契约级名称**                        | 提交合同 `axiom-submission-v1`；AgentSpec workspace 策略 `attempt-worktree`；对 Mission 管理对象越权调用的拒绝码 `mission_managed`；客户端协商的 runtime capability `axiom.control-plane.v1`。                                                                                                                                                                        |
| **代码落位（D12）**                   | `src/main/axiom/`（Control Plane 服务）、`src/shared/axiom-contract/`（zod schema 与类型：`lifecycle.ts`、`mission-objects.ts`、`plan-proposal.ts`、`plan-task-graph.ts`、`mission-params.ts`、`goal-params.ts`、`plan-params.ts`、`task-params.ts`）、RPC 方法经 `src/main/runtime/rpc/methods/index.ts` 注册。禁止在 `@ts-nocheck` 文件内新增逻辑。                 |

## 2. 分层与角色

**rollout（Codex session record）**：Codex 写在该 Attempt 账号目录的 `sessions/YYYY/MM/DD/rollout-<local time>-<thread id>.jsonl` 会话记录，包含对话与 `event_msg / token_count` 限额更新。不是 Axiom Artifact，也不是权威失败分类。M3-06-2a-3 / D88 仅在 Codex 错误文本已判 `usage_limit` 后，有界、只读地取窗口字段交内核解释；该限额 reader 只允许 `{window?, resetsAt?}` 离开，缺失证据沿用原阶梯。M3-06-3-3 的独立 token reader 仅读取 usage 白名单并返回计数与完整性状态，见 §4.6 New tokens and Attempt usage。

**Provider activation（provider 激活记录）**：当前 Axiom profile 中由用户动作产生的本地设置记录 `providerActivations`，保存 provider id、首次动作时间及来源。D37 用它约束启动与空闲认证/用量请求；默认 `{}`，不能由机器全局凭据、PATH 或既有 hook 推断。不是认证成功证明，也不是 Mission Approval。来源限 `agent-launch`、`settings-hook-install`、`integrations-recheck`、`account-added`；具体持久化提案见 `.axiom-work/reports/M0-09-3.md`。

| 名称                         | 类型                                                                            | 职责                                                                                                                                                                                                                         | 不得做                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **Mission Experience Layer** | UI / CLI                                                                        | Mission-first 界面与操作入口；投影 Control Plane 状态                                                                                                                                                                        | 持有权威状态；直接启动 shell；直接写 DB                                         |
| **Mission Intelligence**     | LLM（advisory）                                                                 | 角色：**Planner**（需求理解、计划与 DAG proposal）、**Architect**（架构 Decision proposal）、**Reviewer**（语义 review、验收条件评估的 advisory 部分）、**Replanner**（失败诊断、replan 分级建议、新 PlanRevision proposal） | 改权威状态；标记 VERIFIED/INTEGRATED；授予权限；合并；推翻 deterministic FAIL   |
| **DecisionEngine**           | 接口                                                                            | 对封闭候选集做 `choose / score / classify / rank`。实现：**RulesEngine**（基线，必备）、**Jev**（可选 typed decision model）、小型 classifier、frontier-LLM fallback                                                         | 覆盖依赖 readiness、权限范围、必需测试、Approval 要求、集成顺序、破坏性动作策略 |
| **MissionController**        | Control Plane 服务（`src/main/axiom/mission-controller/mission-controller.ts`） | Mission/Goal/PlanRevision/Task 生命周期、DAG 校验与 readiness、replan 触发、completion gate；是 Orca `run:<runId>` mailbox 的**确定性消费者**（取代 Orca 已退役的 LLM coordinator）                                          | 依赖某个长驻 LLM 会话；内存态调度                                               |
| **Scheduler**                | Control Plane 服务                                                              | 从 READY Task 中按并发、预算、优先级选取并 admission；调用 AgentFactory 与 Execution Kernel 启动 Attempt                                                                                                                     | 越过 readiness；越过预算                                                        |
| **AgentFactory**             | Control Plane 服务                                                              | 把 Task 编译为 AgentSpec（provider/model/reasoning/permissions/budget/workspace）                                                                                                                                            | 生成不受策略约束的权限                                                          |
| **ContextBuilder**           | Control Plane 服务                                                              | 生成内容寻址的 ContextPackage；强制包含集 + 排序候选集 + token 预算                                                                                                                                                          | 注入完整历史或他人 transcript                                                   |
| **MessageRouter**            | Control Plane 服务                                                              | 类型化消息的校验、持久化、按对象关系与订阅路由                                                                                                                                                                               | 全局广播                                                                        |
| **VerificationService**      | Control Plane 服务                                                              | 对不可变候选运行 deterministic checks、acceptance checks、diff/Artifact inspection，编排 Reviewer 与升级                                                                                                                     | 采信 Worker 自述；让 LLM 推翻 FAIL                                              |
| **IntegrationController**    | Control Plane 服务                                                              | 单一集成权威：串行应用候选到集成基线、集成树回归、冲突/修复 Task、批次 promotion                                                                                                                                             | 并行合并；静默解决语义冲突                                                      |
| **ApprovalGateway**          | Control Plane 服务                                                              | 按 policy 生成、投递、校验、消费 Approval                                                                                                                                                                                    | 复用过期或范围不符的 Approval                                                   |
| **RecoveryService**          | Control Plane 服务（`src/main/axiom/recovery/recovery-service.ts`）             | 启动与周期性 reconciliation：对非终态 Attempt 询问执行宿主 liveness 并推进状态                                                                                                                                               | 把 `unverifiable` 判为失败或完成；重复启动                                      |
| **AuditLog**                 | Control Plane 服务                                                              | 不可变 AuditEvent 记录                                                                                                                                                                                                       | —                                                                               |
| **Worker**                   | 临时执行者                                                                      | Claude Code / Codex / Gemini / OpenCode 等在授权 worktree 内执行一次 Attempt；通过 `axiom` CLI 发类型化消息与 Submission                                                                                                     | 自证完成；自行集成；派生 Worker；越权写入                                       |

## 3. 领域对象

| 对象                    | 定义                                                                                                                                                                                                                                      | 权威                                                                                                                                                              | Orca 基础                                                      |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| **Mission**             | 顶层工作对象；含状态、绑定仓库、目标分支、预算上限、policy                                                                                                                                                                                | `missions` 表                                                                                                                                                     | 1:1 对应一个 Orca `runs` 行（作为 mailbox/容器）               |
| **GoalRevision**        | Goal 的一个版本：目标、约束、成功标准、验收标准                                                                                                                                                                                           | `goal_revisions`                                                                                                                                                  | 无                                                             |
| **PlanRevision**        | 一次被接受的计划版本：里程碑分组、Task 集、依赖、验收标准、风险；不覆盖历史                                                                                                                                                               | `plan_revisions`                                                                                                                                                  | 无                                                             |
| **Milestone**           | PlanRevision 内的分组标签 + 出口条件；V1 无独立状态机（A7）                                                                                                                                                                               | 存于 PlanRevision                                                                                                                                                 | 无                                                             |
| **Task**                | 持久工作单元：spec、scope、AcceptanceCriterion（含证明方式）、risk、`retryPolicy.maxAttempts`、budget                                                                                                                                     | 项目级：`task_stages`（D2）；执行级：Orca `tasks`                                                                                                                 | Orca `tasks`（`deps` 保持空，D10）                             |
| **AcceptanceCriterion** | Task 的 `{text, check}` 验收契约；`check.kind = command \| artifact \| human`，分别由精确命令、提交引用的可读非空 Artifact、人工处置证明；Goal 验收仍为字符串                                                                             | Task spec / PlanRevision                                                                                                                                          | 无                                                             |
| **TaskEdge**            | Task DAG 的一条依赖边（readiness 阈值：V1 只支持上游 `INTEGRATED`，D69 修订；`VERIFIED` 枚举保留给 V2，提案带它会被拒）                                                                                                                   | `mission_task_edges`                                                                                                                                              | 无（不用 Orca `tasks.deps`）                                   |
| **FIX_TASK**            | 没有肇事候选的 Mission 级失败（目标分支漂移合并冲突、全部集成后的最终全量回归失败，D70）时由 Control Plane 直接创建的修复 Task（replan 分级 `MINOR_ADJUSTMENT`）；批次级的 CONFLICT / FAILED 不建 FIX_TASK，原 Task 回 `NEEDS_FIX`（D79） | `tasks` + `task_stages`（普通 Task，`spec.kind = fix`）                                                                                                           | 同 Task                                                        |
| **Integration Queue**   | 按序等待集成的 `INTEGRATION_READY` 候选集合，由 IntegrationController 串行消费；持久化为 `integration_batches.status = QUEUED` 的批次                                                                                                     | `integration_batches`                                                                                                                                             | 无                                                             |
| **Attempt**             | Task 的一次执行；`attemptId ≡ Orca dispatchId`（A5）                                                                                                                                                                                      | Orca `dispatch_contexts` + `worker_dispatches` + liveness；Axiom 轻表 `attempt_bindings`（`dispatch_id`、`seq`、`branch`、`agent_spec_id`、`context_package_id`） | 直接复用 + 绑定表                                              |
| **AgentSpec**           | Attempt 的执行合同（非人格）：role、capabilities、provider/model/reasoning、permissions、budget、workspace 策略、contextPackageId、submission contract                                                                                    | `agent_specs`（内容寻址）                                                                                                                                         | `WorkerStartParams` 的 `agent/model/effort` 等为投影           |
| **ContextPackage**      | 本次 Attempt 的最小充分上下文，内容寻址、可复现；Planner 尚无 PlanRevision，M2-09 只存 manifest/render Artifacts，binding 的 contextPackageId 指向 render Artifact                                                                        | Worker：`context_packages` + Artifact 存储；Planner：Artifact 存储                                                                                                | 无                                                             |
| **Submission**          | Worker 提交的不可变记录：attemptId、candidate、report、artifacts、checksRun、limitations、questions、followUps（B5）                                                                                                                      | `submissions`                                                                                                                                                     | 扩展 Orca `worker_done` 结算（D11）                            |
| **Candidate**           | 不可变候选身份：commit + tree hash，由 Control Plane 快照生成（D4）                                                                                                                                                                       | `candidates`                                                                                                                                                      | `attempt_observation_facts` 的 `artifact_git` facet 可追加写入 |
| **Artifact**            | 可寻址输出：代码 diff、报告、契约、截图、日志                                                                                                                                                                                             | `artifacts`（元数据）+ 内容寻址存储                                                                                                                               | 无                                                             |
| **Message**             | 类型化协作消息（§5）                                                                                                                                                                                                                      | Orca `messages`（`payload.axiom`，D9）                                                                                                                            | 直接复用                                                       |
| **Question**            | 阻塞性问题线程                                                                                                                                                                                                                            | Orca `question_threads`（Attempt 运行中的 `ask`）；`decision_gates` 仅用于无活跃 Attempt 的 Task 级阻塞（D7）                                                     | 直接复用                                                       |
| **Decision**            | 架构或执行选择：options、resolution、rationale、authority、provenance、supersession                                                                                                                                                       | `decisions`                                                                                                                                                       | 无                                                             |
| **VerificationRun**     | 对一个 Candidate 的独立验收：checks、commands、tool versions、evidence refs、verdict、verifier                                                                                                                                            | `verification_runs`                                                                                                                                               | 无（可写 `outcome` facet）                                     |
| **IntegrationBatch**    | 一次串行集成：base、候选（V1 单个，D5）、应用结果、冲突、集成树回归证据、Approval、promotion 结果                                                                                                                                         | `integration_batches`                                                                                                                                             | 无                                                             |
| **Approval**            | 绑定精确动作、输入 hash、风险、有效期、resolver、结果的单次授权                                                                                                                                                                           | `approvals`（D7）                                                                                                                                                 | 不复用 decision gate                                           |
| **Policy**              | Mission 级确定性规则：并发、预算、readiness 阈值、Approval 触发条件、验证要求、`nestedWorkerMaxDepth=1`、`unverifiable` 容忍时限（默认 30 分钟）                                                                                          | `mission_policies`                                                                                                                                                | Orca global settings 部分投影                                  |
| **AuditEvent**          | 不可变关键行为记录（含 actor、对象、前后状态、provenance）                                                                                                                                                                                | `audit_events`                                                                                                                                                    | `mutation_receipts` 保留为幂等机制                             |
| **CompletionReport**    | Mission 完成证据链：Goal、PlanRevision、Task、Attempt、Artifact、Decision、验证、集成、promoted commits、风险                                                                                                                             | Artifact（kind=`completion_report`）                                                                                                                              | 无                                                             |

## 4. 状态枚举

### 4.1 Mission

```text
DRAFT → ANALYZING → PLAN_REVIEW → PLANNED → EXECUTING → FINALIZING → READY_FOR_APPROVAL → COMPLETED
READY_FOR_APPROVAL → AWAITING_MERGE → COMPLETED（有远端：集成分支已推到远端，等人在托管平台上合并；D92 d、j）
EXECUTING ↔ REPLANNING
任一非终态 → PAUSED（可恢复到前一状态）/ BLOCKED / FAILED / CANCELED
FINALIZING → EXECUTING（漂移合并冲突或最终全量回归失败，建 FIX_TASK，D70 / D79）
READY_FOR_APPROVAL → FINALIZING（交付前目标分支 HEAD 已变，D70）
```

- `PLAN_REVIEW`：PlanRevision 已 PROPOSED，等待人工或 policy 自动批准。
- `FINALIZING`：所有 required Task 已 `INTEGRATED` 或经授权 `CANCELED`，运行最终全量回归与 completion gate 评估。M4-6a：进入由 Scheduler 的一轮判定（只看 Task 的 stage，至少一个 `INTEGRATED`）；收尾由副作用 `mission.finalize` 执行——核对集成头、只读地看目标分支、评估完成门禁（M4-6a 七项，M4-10 起八项，多一项 `limitations_recorded`）；停下时留在 `FINALIZING`，原因在收尾记录（审计 `mission.finalization`）与待处理项里。M4-10：门禁全部通过时执行器先把 CompletionReport 存成产物，再在重建出同一份报告的事务里记下 `ready`（带报告的编号与哈希）并进入 `READY_FOR_APPROVAL`。REMOTE-1a：目标分支在远端有对应分支时，收尾先取一次这一条分支，以取到的提交为目标头做同样的祖先检查，记录带 `targetRef`；取不到时这次收尾失败、由 outbox 重试，耗尽后记 `finalization_unavailable`，下一轮调度再试；配置的上游在远端已不存在时记 `target_branch_not_found`。
- Delivery 是动作不是状态：`READY_FOR_APPROVAL →（Delivery）→ COMPLETED`。没有远程时本地快进合入后直接 `COMPLETED`（D92 h）；有远程时开 PR，PR 合并才 `COMPLETED`，其间 Mission 处于 `AWAITING_MERGE`（“已交付、等合并”；名字由 D92 d 的 2026-11-28 修订定下）。M4-8a：目标分支没有远端对应分支时的本地快进已实现。REMOTE-2a：有远端对应分支时，交付把集成分支推到远端并进入 `AWAITING_MERGE`。REMOTE-2b：推上去之后在同一次交付里开 PR，开成与否都记审计、都留在 `AWAITING_MERGE`。REMOTE-3a：等待期间只读地读回评审的状态、CI 与评审结论，只记审计、不改状态；读到合并并完成随 REMOTE-3b。
- `READY_FOR_APPROVAL`：等待最终交付 Approval（若 policy 要求）。M4-7a：进入该状态的同一个事务里请求这份 Approval（`delivery`、`PENDING`，绑定完成报告的哈希，72 小时到期）；取消 Mission 撤回它；待处理项里一条 `mission` 项、原因 `delivery_approval_pending`（只能取消）；M4-7b：人在桌面上用 `axiom.approval.grant` / `axiom.approval.deny` 决定它；批准后 Mission 仍在该状态等待交付，待处理项的原因变为 `delivery_approved`（仍只能取消）；过期的请求在有人批准时作废并换一份新的；离开 `PAUSED` 时它的到期时间顺延暂停的时长。M4-8a：`axiom.mission.deliver` 交付成功后进入 `COMPLETED`；交付停下时留在该状态，待处理项的原因变为 `delivery_stopped`（仍只能取消）；目标分支不在收尾时的提交上则回 `FINALIZING`。
- **Delivery / 交付**：把集成基线交到目标分支的最终动作，在交付 Approval 之后：有远程时开 PR（合并后进入 `COMPLETED`，D92 d），没有远程时本地快进合入（D92 h）。M4-8a：本地交付由 `src/main/axiom/delivery/` 执行——它读 git 并快进目标分支，核对与落库仍经 MissionController；没有单独的服务名。REMOTE-2a：远端交付也在这个目录里——再取一次远端的目标分支，只把批准的那个提交推成远端的 `axiom/integration/<missionId>`，推上去后 Mission 为 `AWAITING_MERGE`。REMOTE-2b：接着经内核的托管平台适配开 PR（平台只按 `origin` 的地址或用户自己配置的登录认），标题与正文由批准过的完成报告确定地生成，其中模型或人写的每段文字先单独脱敏、再放进代码块；开不成时记下一个固定的原因词，用同一份 Approval 再交付一次即重试。
- `BLOCKED`：阻塞解除（Approval GRANTED / DENIED、Question ANSWERED、预算经 Approval 上调或 replan）后回到进入前的状态；进入前的状态持久化在 `missions.previous_status`（与 `PAUSED` 相同）。
- `BLOCKED(delivery_denied)`：交付 Approval 被 DENIED；人选择修改后重交（回 `EXECUTING`，走 Goal / plan 调整）或 `CANCELED`；EXPIRED 则重新请求，不自动交付（D70）。M4-7b：由 `axiom.approval.deny` 写入；0.1 里这之后只能取消，“修改后重交”要等重新规划。
- `PAUSED`：停止新 admission 与新 VerificationRun 领取；运行中的 Attempt 按 policy `pauseMode: drain | stop`（默认 `drain`）；集成不开新批次、进行中的批次跑完；wall-clock 预算与 Approval 过期停表；恢复回 `previous_status`（D70）。

### 4.2 GoalRevision

`PROPOSED → ACTIVE → SUPERSEDED`（用户直接编写的 Goal 创建即 ACTIVE；模型提出的修正为 PROPOSED）。Goal 变更 = `MAJOR_REPLAN` 触发。

### 4.3 PlanRevision

`PROPOSED → APPROVED → SUPERSEDED`；`PROPOSED → REJECTED`。同一 Mission 任一时刻只有一个 APPROVED（active）。新 revision 生效时旧 Task 按 `inherit / cancel / rebind` 三种方式处理并记录。

M3-05-2：`TaskSpec.coversGoalCriteria` 可选，最多 50 个非负整数，指向 active Goal 的 acceptanceCriteria 零基索引；Goal 有标准时 Planner 应为每个 Task 声明。`coverage_index_out_of_range` 是提案 / Task 创建的 `plan_invalid` error。`validateTaskAcceptance` 对没有 command 或 artifact 标准的 Task 返回 `acceptance_uncheckable`（空或纯 human），同回合拒绝；适用于提案、Task 创建、REQUEST_SUBTASK 检查与标准替换，旧持久化计划仍兼容读取。

`PlanWarning` 是严格按 code 判别的数据：`incomplete_coverage` 带空 taskIds 和 uncovered `{index,text}`；`scope_overlap` 带两个 Task id 和 paths `{a,b}`；`insufficient_parallel_roots` 带根 Task id、expected / found。warning 不拒绝提案，按 code、taskIds 排序，只在提案时计算并存于 `plan_revisions.proposal.warnings`（旧行默认为 `[]`）；`plan.proposed` 含完整 warning，`plan.approved.after` 含 warnings `{code,taskIds}` 与 coverage `{covered,total}`。后加 Task 不属于该提案的 warnings。

无任一方向依赖路径的 Task 对才检查 scope：两个 literal 互作路径前缀匹配，literal / glob 用 literal 匹配 glob，两个 glob 只在字符串相等时重叠，`.` 与所有路径重叠。`axiom.plan.show / list` 返回持久 warnings；show 另从该 plan 的 GoalRevision 投影 coverage `{criteria:[{index,text,taskIds}],uncovered:number[]}`，供 M4 completion gate（DEF-20 ②）消费。覆盖是 Planner 的声明，不是证明。`axiom plan show` 文本含 WARNINGS / COVERAGE（空为 none）；MCP `plan_propose` 收据含 warnings `{code,taskIds}`，不是重提循环（PROPOSED 时仍为 plan_pending）。warning 可被人批准接受，不替代独立验证。

### 4.4 Task stage（项目级权威，`task_stages.stage`）

```text
DEFINED → READY → RUNNING → SUBMITTED → VERIFYING → VERIFIED → INTEGRATION_READY → INTEGRATED
RUNNING           → NEEDS_FIX（Attempt FAILED / STOPPED / ABANDONED；按原因与预算决定下一步）
VERIFYING         → NEEDS_FIX（FAIL）
INTEGRATION_READY → NEEDS_FIX（IntegrationBatch CONFLICT 或 FAILED，候选 SUPERSEDED，D79）
NEEDS_FIX         → READY（新 Attempt）
任一非终态        → BLOCKED / CANCELED
BLOCKED           → 按原因解除（D70 修订）：回到进入前的非运行 stage（READY / VERIFYING / INTEGRATION_READY …）；只有 Attempt 仍活着的 Question 答复回 RUNNING
```

- `READY` = 上游依赖全部 `INTEGRATED`（V1 只支持这一阈值，D69 修订）∧ PlanRevision APPROVED ∧ Mission EXECUTING ∧ 无阻塞 Question/Approval ∧ 预算未耗尽。
- `INTEGRATION_READY` = `VERIFIED` ∧ 全部上游依赖 `INTEGRATED`；条件在进入时评估。高风险 Approval 只在批次 `PROMOTABLE` 之后（§4.9，D79），Task 级不再要求 Approval。
- `BLOCKED` 的进入原因与解除（D70 修订、D79）：重试预算耗尽（`retry_budget_exhausted`：V1 经桌面 `axiom.task.adjust` 提升 Task maxAttempts → READY，M4 接 Approval；或取消 / replan）、批次 Approval 被拒（`approval_denied`：带理由重做 → NEEDS_FIX，或取消）、阻塞 Question（答复后 Attempt 仍活着 → RUNNING，已结束 → READY，答复进强制上下文）；其余原因解除后回 READY，不回 RUNNING。
- `INTEGRATED` = 所属 IntegrationBatch 已 `PROMOTED`（候选已成为集成基线的一部分）。
- D85 / M3-04b：headless 声明 `blocked_by_scope` → `BLOCKED(scope)`；`candidate_already_correct` / `cannot_reproduce` → `BLOCKED(candidate_disputed)`，均先经 `NEEDS_FIX`、不自动重试。桌面专用 `axiom.task.adjust`（CLI 形状 `axiom task adjust --task … --rationale … [--add-path …] [--max-attempts …]`）以 MINOR_ADJUSTMENT 调整范围 / 预算，或只记录复核 rationale，经持久化 `previousStage=NEEDS_FIX` 回 `READY`；也可取消。调整后须 `attemptCount < maxAttempts`，否则整笔回滚。V1 的人工预算授权使用 desktop-only 方法，Approval 对象留至 M4；已退出的声明 Attempt 仍占一个 seq 并计入 `maxAttempts`。声明不推翻确定性 FAIL。M3-05 增加 acceptanceCriteria 全量替换；仅改标准且已有 ACTIVE Candidate 时保持 BLOCKED，随后显式 `axiom.verification.rerun` 重验同一 Candidate，不消耗新 Attempt（见 §4.8）。原范围 / 预算调整与 rationale-only 重试规则不变。
- 重试预算耗尽 → `BLOCKED(retry_budget_exhausted)`：人选上述预算调整、取消，或重新规划（V1 的 replan 只由人发起，D8 修订；B4）。
- 终态：`INTEGRATED`、`CANCELED`。

### 4.4a Task `waitingOn` 与 Mission 待处理项（M3-09-1 / D86 ③）

`waitingOn = {on, reason, person, taskIds?, runId?, seq?, budget?, until?, missionStatus?}` 是只读投影，不是 stage 或持久状态。`person` 表示此等待需要人处置；`budget = {scope: task | mission, dimension, limit, used}`。`until` 为 UTC ISO 8601。每次读取严格按下表取第一个匹配项；「准入前」指 `DEFINED / READY / NEEDS_FIX`。

| 顺序 | on | 条件 | reason | person / 附加字段 |
|---|---|---|---|---|
| 1 | none | INTEGRATED / CANCELED | integrated / canceled | false |
| 2 | mission | 准入前，Mission 非 EXECUTING，或所属 plan 非 APPROVED | Mission status 原值；后者 plan_not_approved | PLAN_REVIEW / PLANNED / PAUSED / BLOCKED 时 true；missionStatus |
| 3 | dependency | 准入前，同 plan 的上游未全部 INTEGRATED | 任一 CANCELED 时 upstream_canceled，否则 upstream_not_integrated | 仅前者 true；taskIds 为未集成的上游 |
| 4 | question | 准入前、RUNNING 或 BLOCKED，存在 pending gate、Attempt question thread 或未答 typed QUESTION | question | true |
| 5 | approval | 准入前，Mission 有 blocking pending Approval | approval | true |
| 6 | budget | BLOCKED 的最新入 BLOCKED 审计 reason 为 retry_budget_exhausted / token_budget_exhausted；或准入前依次检查 Mission 预算、Task tokens、Task attempts | BLOCKED 原因原值；其余 budget_exhausted / task_tokens / task_attempts | true；budget（已移除的 Task limit 不附带） |
| 7 | admission | 准入前：未来 pending attempt.continue；READY 且 Mission RUNNING 数达到并发上限；READY 且最新 admission_refused 晚于最新 task.stage；否则 | backoff / concurrency / no_eligible_provider / next_round | false，唯无 account cooldown 的 no_eligible_provider 为 true；until 为 dueAt 或最早 cooldown end |
| 8 | verification | SUBMITTED；或 VERIFYING 且 ACTIVE Candidate 最新 run 不为 HUMAN_REVIEW / SPECIALIST_REVIEW / INCONCLUSIVE | run status 原值，无 run 时 QUEUED | false；有 run 时 runId |
| 9 | integration | VERIFIED / INTEGRATION_READY | integration_queue | false |
| 10 | human | VERIFYING 且最新 run 为上述 review 状态；或其余 BLOCKED | 字符串 verdictDetail.reason，否则 human_review；BLOCKED 审计原值，无则 blocked | true；review 带 runId |
| 11 | running | RUNNING | attempt_running | false；最新 binding 的 seq（有 binding 时） |

Task 页（M3-09-2）直接呈现 `waitingOn`：`on · reason` 两个代码等宽原样显示，旁边用界面语言补一句说明；`person=true` 同时显示「需要人工处置」文字与警告状态颜色，false 仅用安静的次要文字。附带的上游 Task 按标题链接、run 链接到验证记录；预算归属与维度、用量及上限、Mission status、Attempt seq 和 until 时间均来自读取值。缺失 `waitingOn` 的旧运行时不显示该行，界面不从 stage 推算等待原因。

Mission 预算仅在 EXECUTING 调用 admission 的 `budgetExhaustion`，次序为 attempts → wall clock → tokens。问题、审批先于预算/退避是本投影的展示次序，Scheduler 的检查次序不同；单一原因使用相同词汇。`provider_concurrency` 没有持久拒绝证据，因此显示 next_round。Mission status 只决定准入前的 Task 等待，不覆盖已运行、提交或验证的工作。

`axiom.mission.pending {missionId}` 返回 `{missionId, items}`；每项 `{id, kind, objectId, taskId?, reason, summary?, blocking, blocks, actions, since, waitingOn?}`。`id = kind:objectId`；summary 仅用对象自己的文本。Task 项携带该 Task 的 waitingOn。since 来自记录此等待的行或审计，规范为 UTC ISO 8601。

Mission 首页（M3-09-3a）按该视图返回的顺序列出全部待处理项，计数严格等于所列项数。

Task 页仅提供该 Task 的待处理项在 `actions` 中列出的操作：处置审查、重验（M3-09-2b-2）、调整与取消（M3-09-2b-3），未列出时不显示控件；`axiom.policy.update` 的控件不在 Task 页：Mission 页的 Policy 块可编辑并发上限与验证的设置，保存前确认（M3-09-4c-2b）；Providers 块可编辑谁规划、谁干活、允许哪些 provider 与是否只用已认证的组合，待处理项“没有可用 provider”里有按钮直接打开它（M3-09-4c-2c）；每个角色的模型与力度（界面上叫“推理强度”）也在 Providers 块里选——模型取内核自带的列表，力度只列内核启动检查对该 provider 与模型接受的档，换 provider 会把该角色的模型清回提供方默认（M3-09-4c-2d）。

| kind（同分次序） | 对象 / 条件 | reason；blocking | actions（按顺序，受当前状态约束） |
|---|---|---|---|
| mission | PLANNED / PAUSED / BLOCKED；ANALYZING 无 PROPOSED plan、无 active Planner；EXECUTING 预算耗尽 | status；预算耗尽时 budget_exhausted（BLOCKED 保留 BLOCKED）；true | start（PLANNED）、resume（PAUSED）、plan（ANALYZING 且预算未耗尽）、cancel，均为 axiom.mission.* |
| plan_review | 每个 PROPOSED PlanRevision | PLAN_REVIEW；true | axiom.plan.approve、axiom.plan.reject（仅 Mission PLAN_REVIEW；PAUSED / BLOCKED 时保留项，actions 为空） |
| question | 非终态 Task 的 pending question；或 Planner 等非 plan Task 的 question | question；准入前、RUNNING、BLOCKED 或 Planner 为 true，已提交后 false | axiom.message.answer |
| human_review | waitingOn=human 且有 runId | waitingOn.reason；true | axiom.verification.resolve（HUMAN_REVIEW）、axiom.verification.rerun、axiom.task.adjust、axiom.task.cancel |
| task_blocked | person=true 的 task budget、无 run 的 human、dependency、admission | waitingOn.reason；true | axiom.task.adjust、axiom.verification.rerun、axiom.policy.update（仅 no_eligible_provider）、axiom.task.cancel |
| subtask_request | pending REQUEST_SUBTASK | REQUEST_SUBTASK；false | axiom.message.resolve |
| follow_up | pending REQUEST with followUp | follow_up；false | axiom.message.resolve |
| stall_notice | current stall notification | stalled；false | axiom.task.cancel |
| supervision_proposal | 全局 open proposal，列于每个非终态 Mission | stalled；false | axiom.supervision.resolve |

M4 给 `mission` 项加了五种情况（M4-6a、M4-7a、M4-7b、M4-8a、REMOTE-2a），都是 blocking=true、actions 只有 axiom.mission.cancel：FINALIZING 且最近一次收尾记录是 stopped，reason 为该记录的原因；READY_FOR_APPROVAL 且最新的交付 Approval 为 PENDING、它的 inputsHash 等于 ready 记录的报告哈希，reason 为 `delivery_approval_pending`，since 取 Approval 的创建时间；同样条件下 Approval 为 GRANTED，reason 为 `delivery_approved`，since 取 `approval.granted` 审计的时间；批准之后这份 Approval 有交付停下的记录（审计 `mission.delivery_stopped`）时，reason 为 `delivery_stopped`，since 取最近一次停下的时间，summary 写明停在哪里。REMOTE-2a：`AWAITING_MERGE` 的 Mission 只有一项，reason 为 `awaiting_merge`，since 取这份 Approval 的 `executed_at`，summary 写明集成分支推到了哪个远端分支、哪个提交。REMOTE-2b：这句话后面接着写 PR 的编号与地址（平台未验证时注明），或没开成的原因词、内核的那一行登录提示与“再交付一次即重试”；actions 不变。REMOTE-3a：读回评审之后，这句话还写明检查在跑、通过还是失败，评审结论，是否与目标分支冲突，以及被关闭、已合并、平台上已不是这个评审、读不到时人该做什么；reason 仍是 `awaiting_merge`，actions 不变。被拒的 Mission 走上表的 BLOCKED 一行，summary 为 `delivery_denied`。批准与拒绝的 action 随 M4-11b 加入。

adjust 只在 Mission PLANNED / EXECUTING、Task DEFINED / READY / NEEDS_FIX / BLOCKED 或 VERIFYING + HUMAN_REVIEW 提供，upstream_canceled / no_eligible_provider 不提供。rerun 需要 ACTIVE Candidate，Task BLOCKED 或 VERIFYING + HUMAN_REVIEW，最新 run 非 QUEUED / RUNNING。各命令仍自行检查参数、权限和竞态；actions 只承诺以上状态条件。BLOCKED Mission 只有 cancel；stall_notice 只有 Task cancel，没有单 Attempt stop。

plan_review 的 Mission 状态过滤明确收窄 M3-09-1 brief 的无条件 action 表：实际 approve / reject 拒绝 PAUSED / BLOCKED，故遵守 brief 同时要求的「按 Mission status 只列可接受调用」。since 的精确性以现有证据为界：预算已持久阻塞用审计，未持久的 token 耗尽只能用当前账本的最近有效测量；账本不保留首次越界时刻。具体来源见 control-plane 的 M3-09-1 小节。

`blocks`：blocking Task 项 = 自身及同 plan 的非终态传递下游 Task 数（去重）；mission / plan_review / Planner question = Mission 非终态 Task 总数；non-blocking = 0。先 blocking，再 blocks 降序，再上表 kind 次序，再 since 升序，再 id 升序。终态 Mission 无项，终态 Task 的 question 不列。每个 person=true 的 Task 应被 blocking question、mission / plan_review、human_review 或 task_blocked 覆盖；Approval 留 M4。裸 kernel gate 可以没有可列出的 message，此时保留 question 等待，不编造 pending item（已知覆盖例外）。

### 4.5 Task 执行投影（Orca `tasks.status`，非权威）

`pending / ready / dispatched / completed / failed / blocked`。`completed` 含义 = 「当前 Attempt 已结算」，UI 不得显示为「完成」。

### 4.6 Attempt（投影：状态不新建表，`attempt_bindings` 只做绑定）

| Axiom 视图                                                                                                                                                          | 来源                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LAUNCH_PENDING`                                                                                                                                                    | `attempt_bindings.dispatch_id IS NULL`：admission 已提交，尚未绑定内核 dispatch；`liveness / workspace = null`，恢复由 M2-08 负责                                                                                                                             |
| `STARTING / RUNNING / SUBMITTED / FAILED / STOPPED / ABANDONED / START_UNKNOWN / STOP_UNKNOWN`                                                                      | Orca `worker_dispatches.state`（`starting→STARTING`、`ready→RUNNING`、`stopping→RUNNING`、`succeeded→SUBMITTED`、`failed`、`stopped`、`abandoned`、`start_unknown`、`stop_unknown`）与 `dispatch_contexts.status`（`circuit_broken` → 视为 FAILED 且触发 B4） |
| `liveness: live / unverifiable / exited`                                                                                                                            | 经 `inspectWorkerTerminal` 读取执行宿主判定（`PtyLivenessVerdict`），不用 fleet 的 agent-status 判定；`live/exited` 原样保留，其余状态折叠为 `unverifiable`，可选 `livenessReason: string \| null` 保留 reason 或非 live/exited 的原始 status                 |
| `workspace: retained / released / pending`                                                                                                                          | `worker_terminal_resources.release_state`（`retained`、`released`；其余 `not_requested / requested / releasing / unknown` 折叠为 `pending`）                                                                                                                  |
| 规则：`liveness = unverifiable` 期间 Attempt 视为仍在 RUNNING，禁止对同一 worktree 冷启动新 Attempt；超过 policy 时限后由 RecoveryService 转 `ABANDONED` 并留证据。 |

#### Supervision rules（M3-06-3；D88 9–10、D60 / D68 修订）

`timeout` 是人设的 Attempt runtime limit，模式 `auto`；超过 Task 的 `budget.maxRuntimeMinutes`（未设则 policy）后沿原停止、确认、保全、结算路径执行，停止与结算 reason 为 `timeout`，计入 `maxAttempts`。Planner 的独立 `runtime_budget_exceeded` 不变。`stalled` 是 headless events.jsonl 的 mtime 距今超过阈值。D88 2026-11-12 修订 / M3-06-3-2 的档位为 `observe | notify | stop`：全局默认起始为 `observe`，Mission 的最新非空覆盖优先，否则继承最新全局档位。`observe` 只记本来何时会采取动作；`notify` 只追加一条待处理记录，不改状态、不发消息；`stop` 沿 timeout 的停止、确认、保全、结算路径，以 `stalled` 为原因计入 maxAttempts。规则顺序为停滞 → timeout → Task token budget；一个 pass 至多执行一个停止规则。

`attempt.supervised` 的共同字段为 `taskId / seq / rule / mode / thresholdSource`；timeout / stalled 使用 `thresholdMs`；timeout 另含 `elapsedMs / action: stopped | stop_unknown`，source 为 `task | policy`，与停止审计同事务；stalled 另含 `idleMs / lastEventAt`（ISO 时间），source 为 `measured | default | e2e`；`observe` 与 `notify` 各按 Attempt + mode 仅一次，另含 `wouldActAt = lastEventAt + thresholdMs`（ISO 时间）；`stop` 另含 `action: stopped | stop_unknown`，与停止及结算审计同事务。早先 observe / notify 不阻止 stop。

`supervision.updated {rule, before, after}` 是 Mission 覆盖改变的审计 payload（actor=user，object=mission，before / after 为覆盖值或 null）。`supervision_settings` 按 rule / mission_id / revision 只追加修订，mission_id 空字符串表示全局，Mission mode=null 清除覆盖，全局不可清空。`axiom.supervision.show` 为 read；`axiom.supervision.update` 只接受 desktop，重复值不写修订。全局决定只在修订中记录 actor=user、provenance.kind=user，无 Mission 审计。

`notifications` 是 show / update 返回的停滞待处理项列表：`{missionId, taskId, seq, attemptId, idleMs, thresholdMs, thresholdSource, lastEventAt, notifiedAt}`。来源是 notify 审计，按时间从旧到新；仅保留 Task 的最新、未提交 RUNNING Attempt，给定 missionId 时只列该 Mission。恢复输出不移除该项；Attempt 不再 current 后列表移除，审计保留。

`attempt.cadence {taskId, seq, maxEventGapMs, samples, resolutionMs, partial}`：按 runtime 在内存中采样 live/current headless Attempt 的事件静默；文件缺失或不可读时跳过。Attempt 不再是 Task 的最新、未提交 RUNNING Attempt（或 binding 消失）后仅写一次；`maxEventGapMs` 是所采到的最大静默，`resolutionMs = ATTEMPT_RECONCILE_INTERVAL_MS = 60_000`。首次采样晚于 binding 创建两周期则 `partial=true`；重启丢失内存记录，不重建。

停滞常量：`STALL_DEFAULT_THRESHOLD_MS = 1_200_000`（20 分钟）、`STALL_MIN_THRESHOLD_MS = 300_000`（5 分钟）、`STALL_CADENCE_WINDOW = 20`、`STALL_MIN_VERIFIED_ATTEMPTS = 5`、`STALL_GAP_MULTIPLIER = 2`。跨 Mission 按审计 sequence 降序选最新 20 条 qualifying cadence（非 partial、至少两次采样、Submission 的 Candidate 有 PASS VerificationRun）；至少 5 条才取 `max(5 分钟, 2 × 最大 maxEventGapMs)`，否则 default。仅 e2e enabled 时正整数 `AXIOM_E2E_STALL_THRESHOLD_MS` 优先，source=e2e。每 pass 惰性计算至多一次。token 计量与执行见下节 M3-06-3-3 / M3-06-3-3b；TUI 不采样或观察停滞，也不执行 token 规则。

M3-06-3-2b 的 `attempt.supervision_reconciled` 按 observationSequence 恰好一次，payload 为 `{taskId, seq, rule: stalled, mode: observe | notify, observationSequence, outcome, endedBy, endedAt, savedMs?}`。outcome：`hit`（无 Submission 而 timeout / failed / unchanged，或 Candidate 仅有终态且有 FAIL、无 PASS）、`false_positive`（Candidate 有 PASS）、`inconclusive`（外因打断、声明 no_change / blocked、其它停止、abandoned、全 CANCELED 验证或未知结尾）。当前 Attempt 或尚有非终态验证且无 PASS 时 pending，不写审计。endedBy 为 `timeout | failed | unchanged | verification_pass | verification_fail | interrupted | declared | stopped | abandoned | canceled_runs | unknown`；endedAt 是决定事实的 ISO 时间（验证结果用 Submission 时间），仅 hit 有 `savedMs = max(0, endedAt − wouldActAt)`。已写结果不因后来的验证重跑改变。

证据窗口从最新全局修订的 audit_sequence 与最新已解决提议的 through_sequence 之较大者之后开始，另有全量 total；`known = hits + falsePositives`，inconclusive 单列，hitRate 在 known=0 时为 null，savedMs 只累加 hit。达到至少 20 条 known、hitRate ≥ 0.9，系统创建一个全局 `supervision_proposals` 提议（observe → notify → stop）；每条规则最多一个 `OPEN`。状态为 `OPEN → ACCEPTED | DISMISSED | SUPERSEDED`，不自动过期。桌面专用 `axiom.supervision.resolve` accept 追加 provenance.kind=proposal 的全局修订，dismiss 只关闭提议；直接改变全局模式会 SUPERSEDED 旧提议。两种回答都重开证据窗口；这不是 Decision 或 Approval 对象。

`budget_exhausted` 是 Task token 监工规则与停止原因，mode=`auto`，thresholdSource=`task`，使用 `thresholdTokens` 与 `usedTokens`（该 Task 所有 Attempts 的账本合计），不使用 thresholdMs。达到或超过 cap 时，经共用停止 / 保全 / current fence，在 `recovery_token_stop` 事务依次记 `attempt.supervised {rule,mode,thresholdTokens,usedTokens,thresholdSource,action}`、`attempt.stopped {reason:budget_exhausted}`、可用的 `attempt.preserved`，然后 `NEEDS_FIX(budget_exhausted) → BLOCKED(token_budget_exhausted)`。这是计入次数的工作性失败，Attempt 投影仍为 STOPPED；不论还有几次都不自动重试。stop_unknown 只记 supervised 与 stop_unknown，不保全或结算。旧 pass 或已提交 Attempt 无权结算。

`token_budget_exhausted` 是 Task BLOCKED 的 reason；token stop 的 previousStage 为 NEEDS_FIX，READY 准入拒绝的 previousStage 为 READY。桌面 `task.adjust {maxTokens}` 必须高于 Task 已用量，经原 previousStage 路径恢复；次数也耗尽时需同时提高 maxAttempts。`task_tokens` 是 Scheduler 跳过已到 cap 的 READY Task 的原因，继续检查其它 Tasks；Task 的 `budget.exhausted {dimension:maxTokens,limit,used}` 与 stage 变更同事务。Mission 的同名 budget.exhausted 审计对象是 mission，阻塞原因为 budget_exhausted、round.blocked=maxTokens；不停止已运行 Attempts。Planner 启动也检查 Mission token cap，但其用量不计入。

#### New tokens and Attempt usage（M3-06-3-3；D88 2026-11-12 修订 ③）

**新 token（new tokens）**：未命中缓存的输入 + 缓存写入 + 输出。Codex 的 input 包含缓存，因此为 `max(0, input_tokens − cached_input_tokens) + output_tokens`（cache writes 已在 input 内）；Claude 为 `input_tokens + cache_creation_input_tokens + output_tokens`。reasoning 单列展示，但已在 output 中，不能再次相加。Task 的 `budget.maxTokens` 是所有 Attempt 的总上限，policy 的 `budget.maxTokens` 是 Mission 总上限；M3-06-3-3b 在 headless Worker 的 supervision pass 执行 Task 上限，在 admission 执行 Task / Mission 上限。

`attempt_token_usage` 是以 dispatch_id 为主键的计量账本，不是 Attempt 状态机。保存 Mission / Task / seq / provider、六个 token 数、`status`、`final`、`measuredAt`；final 行不可更改。覆盖非 final 行时每个计数取 stored/read 较大值；任一读数降低，或 unavailable 且旧行有数字，则 status=partial，定稿也遵循此规则。Codex 跳过 info=null 的纯限额记录；有 info 但无可用 last_token_usage 才使窗口 partial。usage status：`complete`（读取窗口完整，零也有效）、`partial`（有界读取可能遗漏窗口，或窗口内 token usage 记录不可用）、`unavailable`（无来源或文件不可读）。Codex 窗口从当前 dispatch.created_at（含）到下一 binding 恢复同一 thread 的 dispatch.created_at（不含）；读取前序记录只维持 baseline，不计入当前 Attempt。Claude 按消息 id 对各字段取最大值，包含子 Agent 消息，不读 result.usage。

`axiom.mission.usage {missionId, taskId?}` 是只读视图，无 CLI：返回 Mission limit / used、按 listTaskStages 顺序的 Task limit / used 及按 seq 排序的 Attempt 明细。limit 未设为 null；used 包含 final 与非 final 行。taskId 只缩小 tasks，Mission used 仍是全部 Task 之和。Planner 不计量；TUI 结束时为 unavailable。退出审计的 usage 保留 harness 自己的报告，Codex 仍是 thread 累计值。

### 4.7 Candidate

`ACTIVE → SUPERSEDED`。

**Candidate 的引用**（M4-1a）：`refs/axiom/candidates/<candidateId>` 指向 Candidate 的 commit。提交事务之前以 create-only 的 `update-ref` 建立，不运行仓库 hooks；重放的提交不再建。建不上不拒绝提交，同一事务记审计 `candidate.pin_failed`，`after` 为 `{ ref, reason }`，reason 只有 `ref_conflict`（引用已存在且指向别的 commit）与 `unavailable`（其余情况）两种。提交随后被拒绝时引用留下，它不是 Candidate。没有任何路径移动或删除这个引用；M4-1a 之前的 Candidate 没有它，合并执行器动手前补建。

### 4.8 VerificationRun

```text
QUEUED → RUNNING → PASS | FAIL | INCONCLUSIVE
INCONCLUSIVE → HUMAN_REVIEW → PASS | FAIL（V1；SPECIALIST_REVIEW 保留给 DEF-40）
任一非终态 → CANCELED（候选被 SUPERSEDED）
RUNNING → QUEUED（应用启动时由 VerificationService 重排队，D64 修订）
```

Review 只能收敛 `INCONCLUSIVE`；已结算的 `PASS` / `FAIL` 不能改判。V1 没有 Reviewer（D82 / DEF-40），每个 INCONCLUSIVE 在同一结算事务内进入 HUMAN_REVIEW，Task 保持 VERIFYING；即使策略指定 specialist 也不进入 SPECIALIST_REVIEW。该保留状态仍在兼容转换表中。

M3-02（D65 / D68）完整转换表：

| 当前状态             | 可转入                                     |
| -------------------- | ------------------------------------------ |
| QUEUED               | RUNNING、CANCELED                          |
| RUNNING              | PASS、FAIL、INCONCLUSIVE、QUEUED、CANCELED |
| INCONCLUSIVE         | SPECIALIST_REVIEW、HUMAN_REVIEW、CANCELED  |
| SPECIALIST_REVIEW    | PASS、FAIL、HUMAN_REVIEW、CANCELED         |
| HUMAN_REVIEW         | PASS、FAIL、CANCELED                       |
| PASS、FAIL、CANCELED | 无（终态；仍可更新 cleanupPending 元数据） |

M3-02 新增 phase `checking`（确定性命令执行中）与 `verdict`（证据已持久化、判定已结算）。verdict reason：`checks_failed`（FAIL）、`environment`（环境失败，直接交人）、`flaky`（重跑通过）、`known_flaky`（人工隔离名单）、`non_code`（解析后的 Task 标准没有 command，必须先有有效 Artifact，再按 nonCodeTasks 路由人工处置）、`policy_invalid`（旧策略不符合严格 schema，直接交人）；PASS 的 reason 为 `checks_passed`。INCONCLUSIVE 保持 Task VERIFYING；M3-05 同事务追加 `verification.escalated {to:HUMAN_REVIEW,reason,escalation,routing}`，routing 为 human 或 specialist_unavailable。run.status 为 HUMAN_REVIEW，verdictDetail.verdict / reason / acceptance 保留原始判定。verdictDetail 只存摘要与 Artifact 引用；完整命令输出及摘录在内容寻址的证据中。

M3-03（D65 2026-10-24 修订）新增 verdict reason：`scope_violation`（FAIL，候选改动越界）、`secret_detected`（FAIL，新增行命中密钥模式）、`dangerous_change`（INCONCLUSIVE，危险路径未在 scope 中明确命名）、`diff_too_large`（INCONCLUSIVE，patch 超过扫描上限）。diff 不可得仍为 `environment`，detail 为 `integration_base_unavailable` / `merge_base_unavailable` / `diff_unavailable`；diff 给出的 INCONCLUSIVE 一律 escalation=human。

M3-03b（D65 修订 ⑦–⑨）新增 `test_tampering`（INCONCLUSIVE，测试删除、跳过 / 聚焦标记净增、断言净减或抑制注释净增，直接交人）、`artifact_missing`（FAIL，非代码 Task 没有引用 Artifact）、`artifact_invalid`（FAIL，非代码 Artifact 为空、UTF-8 无效或 JSON 无效）。非代码 Artifact 不可读为 `environment`，detail=`artifact_unreadable`，直接交人。`non_code` 取代旧 `no_checks`：即使仓库门禁全绿也不 PASS；`nonCodeTasks=human_confirm` 交人，`artifact_only` 按 `inconclusiveRouting`。代码 Task 未声明 artifact 标准时，Artifact 检查只记证据；声明时必须有至少一个符合 kind 的有效引用。

M3-01 的 `verdictDetail.phase`：`claimed`（事务领取）、`prepared`（独立 worktree 已 detached 检出并核验 Candidate commit/tree）、`prepare_failed`（准备失败，INCONCLUSIVE）、`requeued`（重启回收后重排队）、`canceled`（Candidate SUPERSEDED、Candidate 行缺失 `candidate_missing` 或 Task stage 已改变）。`prepared` 仍是 RUNNING，不代表验证通过；M3-02 才执行检查并产生 verdict。重启重排队或带匹配 `verification.rerun_requested` 审计的新 run 可续接已 `VERIFYING` 的 Task，不回退 stage；其它 QUEUED 仍要求 SUBMITTED。每次领取递增 `claimCount`，记录 `runtimeEpoch / worktreeId / startedAt / finishedAt`；VerificationService 在启动时先回收旧 worktree 再重排队，保留旧审计与 Artifact。回收失败的 run 保持 RUNNING 与旧 epoch，标记 cleanupPending，由后续 kick / 60 s tick 重试；不阻止其他 run 或 Control Plane 启动。

M3-05 人工处置：desktop-only `axiom.verification.resolve {runId,verdict:PASS|FAIL,rationale,criteria?:number[]}` 只接受 HUMAN_REVIEW、Task VERIFYING 及归属匹配的 ACTIVE Candidate。rationale 必填、最多 4,000 字符；`redactContext` 命中秘密返回 `invalid_argument / secret_in_rationale`，不写入；criteria 为本 run acceptance 的零基索引，最多 50 个，越界拒绝。`verdictDetail.resolution={verdict,rationale,criteria,by:user,at}` 与 `verification.resolved` 是人工判定的记录；原始 verdict / acceptance 不改写。PASS 推 Task VERIFIED（actor=user）；FAIL 沿既有 NEEDS_FIX → READY 或 BLOCKED(retry_budget_exhausted)，与确定性 FAIL 共用 maxAttempts。已 PASS / FAIL 返回 `illegal_transition / deterministic_verdict_final`，其它非待审状态返回 run_not_pending；收据与状态事务一起提交，重放不重复审计。

M3-09-2b-1（D82 2026-10-26 / 2026-11-13 修订）：人工处置增加可选参数 `disposition`，由 Control Plane 按 run 自己记录的 `verdictDetail.reason` 决定是否必填。四个值为 `fixed`（退回去修，不表示已经修好）、`rejected`（检查标错了）、`intentional`（标出的改动是有意的）、`not_worth`（确有其事但不值得修）。以下为规范定义；共享函数 `allowedVerificationDispositions` 是代码中的唯一规则，主进程执行，后续界面读取同一函数。

| 人工 verdict | run 的 reason | 允许的 disposition / 存储规则 |
| --- | --- | --- |
| FAIL | 任意原因 | `fixed`；省略也记为 `fixed`，其它值拒绝 |
| PASS | `acceptance_human`、`non_code` | 无；必须省略，不存该键（计划要求的人工确认，没有要驳回的发现） |
| PASS | 其它原因，包括缺失或未知原因 | 必填 `rejected`、`intentional` 或 `not_worth` |

disposition 描述整条 run，不描述每条发现或 criterion；与 rationale 一起记入 `verdictDetail.resolution.disposition` 和 `verification.resolved.after.disposition`。不适用时两处都省略键；旧处置可以没有该字段，不迁移。它是 DEF-33 的噪音样本，V1 只存不计算；不能改变检查自己的 verdict / reason / acceptance 或推翻确定性 FAIL。

Task 页的处置表单与历史记录共用同一组说明（M3-09-2b-2）：`fixed` — sent back to be fixed（退回修复）；`rejected` — the flag was wrong（检查标错了）；`intentional` — the flagged change is intended（标出的改动是有意的）；`not_worth` — real, but not worth fixing（确有其事，但不值得修复）。代码原样等宽显示。

`axiom.task.adjust.acceptanceCriteria` 全量替换标准，按提案校验对象与命令；VERIFYING 仅在 ACTIVE Candidate 最新 run 为 HUMAN_REVIEW 时可调整。desktop-only `axiom.verification.rerun {taskId,rationale}` 接受此 VERIFYING 状态，或有 ACTIVE Candidate 的 BLOCKED（无 QUEUED / RUNNING 验证）；其它状态返回 `illegal_transition / task_not_rerunnable`。它将待审 run CANCELED（保存 `verdictDetail.rerun={rationale,by:user,at}`），为同一不可变 Candidate 新建 QUEUED，必要时 BLOCKED → VERIFYING，并记录 `verification.rerun_requested` 与收据。已 PASS / FAIL run 不变，不新增 Attempt；重验执行完整验证计划。CLI 形状为 `axiom verification resolve --run … --verdict PASS|FAIL --rationale … [--criterion <n>]...`、`axiom verification rerun --task … --rationale …`；人工动作仍受 D78 desktop 调用方限制。`verification list --status HUMAN_REVIEW` 列待审 run，文本输出含 reason / escalation。

下一 Attempt 的失败证据以引用后的 rationale 显示 `A human resolved verification run <id> as FAIL: ...`；被选 criterion 显示 `[fail] <text> — a human judged this failed: ...`；重验显示 `Verification was re-run on the same candidate after the criteria changed: ...`。PASS resolution 不增加失败行。调整行增加 `acceptance criteria replaced (<n> → <m>)`；引用、脱敏与 8 KiB 预算规则见 control-plane 的 ContextPackage 节。

### 4.9 IntegrationBatch

```text
QUEUED → APPLYING → TESTING → PROMOTABLE → PROMOTED
APPLYING → CONFLICT      （→ 原 Task NEEDS_FIX，修复从集成基线 + 预合并的旧候选继续，D79）
TESTING  → FAILED        （→ 原 Task NEEDS_FIX，修复从失败批次的合并 commit 继续，D79）
PROMOTABLE → AWAITING_APPROVAL → PROMOTED | REJECTED
任一非终态 → SUPERSEDED
APPLYING / TESTING → QUEUED（应用重启时由 RecoveryService 丢弃临时分支后重排队）
```

`PROMOTED` = 集成基线 ref 前进到该批次的合并 commit；Delivery（集成基线合入目标分支）是 Mission 级动作，见 §4.1。
`AWAITING_APPROVAL` 与 `REJECTED` 留在枚举里，V1 不用：合入自动进行，唯一的 Approval 在交付前（D92 a）。

**批次的执行**（M4-1b）：批次的记录在合并执行器动手时写入，直接是 `APPLYING`，排队的是 outbox 里的 `integration.apply`。临时工作树由内核建在集成基线上，分支 `axiom/integrating/<batchId>`；合并在游离 HEAD 上做，分支留在基线上，随工作树由内核删除（被中断的一次留下的同名分支会被下一次重用，内核不删它重用的分支，留给 M4-4 清扫）。合并 commit 固定在 `refs/axiom/batches/<batchId>/merged`（create-only，不运行仓库 hooks；日期取批次的创建时间，同一批次重做得到同一个 commit）。中断的 `APPLYING` 由同一条副作用原地重做；回到 `QUEUED` 的那条边留给完整的重启恢复（M4-4）。三次都没法尝试时批次 `SUPERSEDED`，Task `BLOCKED`（`integration_unavailable`）。

**合并树回归**（M4-2a-2）：批次到 `TESTING` 后，同一次执行在临时工作树的合并 commit 上跑回归——`setupCommands`、该 Task 的命令型验收项、`integrationGates`（缺省取最高一档已配置的门）——记成一条属于这个批次的 VerificationRun（`batchId`；verifier 为 `IntegrationController`；`verdictDetail.baseline.kind` 为 `integration_merge`，带批次的 base 与合并 commit）。这样的 run 不进人工处置；读取候选验证的地方都看不到它，指明批次才列出。`PASS` → `PROMOTABLE`（没有任何命令可跑也是 `PASS`，detail 记 `no_commands`）；`FAIL` → `FAILED`，候选 `SUPERSEDED`，Task 经 `NEEDS_FIX` 回 `READY`，重试用尽则 `BLOCKED`；`INCONCLUSIVE`（包括跑完后临时工作树已不在合并 commit 上：`environment` / `scratch_changed`）→ 批次留在 `TESTING`，这一次执行算失败，三次后同上面的 `integration_unavailable`。中断的 `TESTING` 由同一条副作用原地接着做：不重新合并，取消旧的 run、新开一条。outbox 停止时回归被叫停，不算一次尝试；回归期间请求不再成立（Task 被人阻塞或取消、候选作废、Mission 结束）时，它取消自己的 run 并让出。每次执行先关掉本 Mission 再也做不完的开放批次（原因 `request_stale`）。集成基线到 `PROMOTED` 才动（M4-2a-3）。

**晋升**（M4-2a-3）：回归 `PASS` 的同一次执行里，临时工作树还回去之后，执行器再看一眼请求（Mission `EXECUTING`、Task `INTEGRATION_READY`、候选 `ACTIVE`；否则什么都不写，稍后再来，不算一次尝试），然后由 `advanceIntegrationHead` 动集成基线：ref 读不到、不存在或是符号引用 → 不动（`integration_head_unavailable`）；已经在合并 commit 上 → 算成功，不写；不在批次的 base 上 → `integration_head_moved`；被某个工作树检出 → `integration_branch_checked_out`；否则一次带旧值的 `update-ref`（不运行仓库 hooks），再读一遍，以读到的为准。成功后一个事务：批次 `PROMOTED`；Task 仍是 `INTEGRATION_READY` 且候选 `ACTIVE` 时 → `INTEGRATED`（actor `IntegrationController`，原因 `integration_promoted`），否则 Task 留在原处；审计 `integration.batch_promoted`（base、合并 commit、`taskIntegrated`、`caughtUp`）。**记录的集成头**是最近一次 `integration.batch_promoted` 的合并 commit，还没有则是 Mission 启动时的 `integration.base_created` / `integration.base_reused`；新批次只从它开始，否则 `integration_head_unexpected`，三次后同上面的 `integration_unavailable`。**以 ref 为准**：Mission 有 `PROMOTABLE` 的开放批次时，每次执行先读集成头（先于关掉做不完的批次），重试用尽时对自己候选的批次也一样；合并 commit 正是集成头的批次补记为 `PROMOTED`（`caughtUp`），不管它的 Task 或 Mission 后来怎样，这样的批次不会被作废；读不到集成头时 `PROMOTABLE` 的批次留着不动。`PROMOTABLE` 的批次由同一条副作用接着晋升：不建工作树、不重新合并、不重跑回归。批次已 `PROMOTED` 而 Task 后来才回到 `INTEGRATION_READY`（人解除了阻塞）时，请求再跑一次只把 Task 记为 `INTEGRATED`。合并用的 git 调用带 `GIT_CEILING_DIRECTORIES`（给它的目录的上一级），走不出那个目录；读集成头的那一次例外。目标分支不动；仍没有入队方（M4-2b）。

**集成请求**（M4-2b）：Scheduler 的每一轮在重算就绪之后、准入新的 Attempt 之前调用 `requestIntegrations`（Mission 不是 `EXECUTING` 时不做事）。新请求要三条都成立：Task 是 `VERIFIED` 且有 `ACTIVE` 候选；这个候选最近一次不属于批次的 VerificationRun 是 `PASS`（人工处置的 `PASS` 也算）；每个上游 Task 属于同一 Mission、同一 PlanRevision 且已 `INTEGRATED`。成立则一个事务里写 `INTEGRATION_READY`（actor `IntegrationController`，原因 `integration_requested`）、入队 `integration.apply`、记审计 `integration.requested`（`taskId`、`runId`、`again: false`）；不成立的 Task 什么都不写。先后按 Task 最近一次进入 `VERIFIED` 的审计序号，没有这条事件的排最后，再按 Task id。**重新请求**：Task 在 `INTEGRATION_READY`、候选仍 `ACTIVE`、而它的 `integration.apply` 不存在或已经结束（`failed` / `retired` / `done`）时，下一轮重新入队并记 `again: true`，不看验证记录；`pending` / `running` 的请求不动（保住已用的次数与延迟）。每个 Task 一个事务：一个失败只回滚它自己，只留一行不含错误内容的警告，不挡其余 Task，也不让这一轮失败。请求在既有的触发（阶段变化、调整、policy 更新、开始、恢复、解除阻塞、启动）带来的一轮里发出；SWEEP-1 起兜底巡检每分钟也带来一轮（见下一段），所以请求已经结束、Task 却仍在 `INTEGRATION_READY` 的，约每分钟重新入队一次。

**调度兜底巡检**（SWEEP-1）：每 60 秒的对账 tick 做完对账之后，`sweepExecutingMissions` 给每个 `EXECUTING`（M4-6a 起也包括 `FINALIZING`）的 Mission 请求一轮调度，触发名 `sweep`；启动时不加（启动自己有 `resume` 那一轮），不是新的定时器。它只补"丢了的一轮"——那一轮失败了，或者变化在 Control Plane 之外（新装或刚登录的 provider）。一轮本来就重读全部持久状态，所以巡检不带任何内存态。`scheduler.round` 审计里的 `sweep` 表示是巡检准入了东西：有一个触发丢了，值得查。巡检的一轮遇到"没有可用 provider"时，只有 `admissionRefusalRecorded` 答"否"才写 `task.admission_refused`——该 Task 最近一条拒绝存在、晚于它最近一次阶段变化、内容相同（按 JSON 文本）就不再写，这正是读模型认"哪条拒绝算数"的规则；事件触发的一轮照旧每次写。一轮正在跑时到来的 `sweep` 不顶替已经在等的触发，没有在等的才自己等。e2e 下默认不巡检，`AXIOM_E2E_RUN_SWEEP=1` 才开。限制：巡检不是免费的——每个等待的 Task 一个事务，只卡在 provider 上限的 Task 每分钟重建一次合同（内容变了才写）；失败的一轮每分钟失败并警告一次；丢失的触发最多晚一个 tick 才补上。

**集成的读数据**（M4-5a）：`axiom.task.list` / `axiom.task.show` 的每个 Task 带可选的 `integration`——它最近一个批次的 `batchId`、`candidateId`、`status`、`baseCommit`、`mergeCommit`、`conflicts`、`updatedAt`（没有批次的 Task 不带这个键，较早的批次不列出）；`axiom.mission.show` 带可选的 `integration`——集成分支名 `branch` 与 `recordedHead`。`recordedHead` 是库里记的集成头（最近一次晋升的合并 commit，否则启动时记下的基线），也就是批次开始时核对分支用的那个值，不是现读分支：晋升之后可能慢一拍，分支被人手动挪动它不知道。只读，不新增 RPC 方法；`axiom.mission.list` 与各 mutation 的响应不带。一个批次的合并树回归用 `axiom.verification.list` 加 `batchId` 读。界面是 M4-5b。

### 4.10 Approval

`PENDING → GRANTED | DENIED | EXPIRED | REVOKED`；`GRANTED → CONSUMED`（单次使用，执行后即消费）。

M4-8a：交付成功的同一个事务里写 `CONSUMED`、`outcome` 与 `executed_at`；别的 action kind 还没有消费方。REMOTE-2a：`outcome` 多一个值 `pushed`（集成分支已推到远端，Mission 进入 `AWAITING_MERGE`）。

### 4.11 Decision

`PROPOSED → ACCEPTED | REJECTED`；`ACCEPTED → SUPERSEDED`。

### 4.12 Question

M3-04b-3：报告中的 **typed QUESTION item** 是绑定 Task 的 `messages.payload.axiom.question = {text, options}`，与运行中 `axiom attempt ask` 的内核线程分开。它不随 Attempt 关闭；`pending | answered` 是 `question.answered` 审计的投影，不是新生命周期或表。未答时阻止该 Task 的后续 admission；已答内容进入后续 Attempt 的强制 `Answered questions` 上下文（引用文本、最新 10 条、总计 ≤4 KiB）。

**Follow-up item** 是 `REQUEST` 消息的 `followUp: {text}`；由 `followup.resolved` 审计派生 pending。人可 accept / reject，accept 只记录决定，另用 `axiom.task.create` 创建 Task（MINOR_ADJUSTMENT）。报告的 questions / followUps 各最多 20 条、每条 2,000 字符，每类前 10 条转消息，超出数记 `submission.items_truncated`。

`question.answered`（typed）：objectKind=`message`、objectId=问题消息 id、actor=`user`，after=`{status:'answered',taskId,attemptId,answer,by:'user'}`；answer ≤4,000 字符且只存于该审计。`followup.resolved` 同样关联消息，after=`{decision,rationale,taskId,attemptId}`。`secret_in_answer` 为 `invalid_argument` 的拒绝原因：typed / kernel answer 正文命中 `redactContext` 的秘密模式时拒绝且不写入。两条人工路径仍为 desktop_only；内核 Question 的状态与关闭规则不变。

`OPEN → ANSWERED | WITHDRAWN`（映射 Orca `pending / answered / closed`）。

### 4.13 其它固定词汇

- Liveness verdict：`live / unverifiable / exited`（执行宿主拥有执行真相）。
- Replan 分级：`NO_REPLAN / MINOR_ADJUSTMENT / MAJOR_REPLAN`（V1：`MAJOR_REPLAN` 只由人发起，`MINOR_ADJUSTMENT` 是 Control Plane 确定性动作的审计标签；自动分级在 V2，D8 修订、DEF-36）。
- 风险等级：`low / medium / high`；`high` 默认需要 Approval。
- Verification check 结果：`pass / fail / environmental / inconclusive / skipped`（D68；`environmental` 包括 `tool_missing / timeout / killed / setup_failed`；`skipped` 需给出 `time_budget_exhausted / setup_failed` 等策略依据）。

| 词汇                                      | 值与含义                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `settlement.kind`                         | Attempt 退出分类：`failed`、`interrupted`，以及 D85 的 `unchanged`（headless exit 0、有效报告、快照树等于 ACTIVE Candidate）、`no_change`、`blocked`。后三者均记 `attempt.failed.reason = process_exited`；声明的两类不创建 Submission / Candidate、不自动重试，保留原因及只读 `worktreeChanged` 证据；不是新生命周期状态。 |
| headless report `outcome`                 | 可选的判别联合：`{outcome: submitted}`（省略等同 submitted）、`{outcome: no_change, reason: candidate_already_correct \| cannot_reproduce}`、`{outcome: blocked, reason: blocked_by_scope, paths}`（1–50 条非空路径，每条 ≤500 字符）；是 Worker 声明，不能改变确定性 FAIL。终端 SubmissionReport 不变。                    |
| `task.adjusted`                           | 人经 `axiom.task.adjust` 改 Task spec / retryPolicy 的审计；记录前后 allowedPaths / maxAttempts、addedPaths、rationale、afterAttemptSeq、origin=user、resolvedMessageIds，并写 `plan.minor_adjustment`。调整与待处理项解决、stage 转换在同一事务。                                                                          |
| `blocked.resolved`                        | 对带 `blocked {reason, paths}` 的 BLOCKED 消息的解决审计，objectKind=message / objectId=messageId，decision 为 adjusted 或 canceled；消息 pending 从是否存在该审计派生，无第二状态存储。                                                                                                                                    |
| `skippedAttempts`                         | 基线回溯跨过的 `unchanged \| no_change \| blocked \| interrupted` Attempt（seq 升序）；下一 ContextPackage 引用声明与其后的人工作业调整，仍续 ACTIVE 且最新 FAIL 的 Candidate。首个 Attempt 声明后无 Submission 时从 integration 开始并保留这些行。                                                                                        |
| `evidence_command_invalid`                | D85：模型提案的 `acceptanceCriteria[].check.command` 不满足单行、无 shell 操作符、程序允许名单规则；`plan_invalid` 错误附精确字段 path，同回合退回 Planner；REQUEST_SUBTASK 对应 `evidence` 检查失败。                                                                                                                      |
| `requiredEvidence (retired)`              | D85 rule 2：新提案非空字段返回 `required_evidence_retired`，裸字符串标准返回 `criterion_shape`，均带精确 path。兼容读取只经 `resolveAcceptance`：旧字符串变 human，旧命令按顺序去重并追加为 `Command passes: …` command 标准；不迁移存储。                                                                                  |
| `check.kind`                              | `command` 携带一条 D85 边界内命令（仓库根执行，exit 0）；`artifact` 可选 artifactKind，引用必须可读非空且格式有效；`human` 仅用于命令和 Artifact 都无法证明的标准。                                                                                                                                                         |
| `acceptance_human`                        | 所有确定性标准及检查通过但仍有 human 标准的代码 Task：INCONCLUSIVE、escalation=human、detail 为数量，Task 保持 VERIFYING。V1 无 Reviewer；每个人工标准需要人工处置。纯非代码 Task 仍走 non_code。                                                                                                                           |
| `VerificationAcceptance`                  | verdictDetail.acceptance[] 中每条标准的 index/text/check/result/checkIndexes/artifactIds；result 为 pass、fail、inconclusive、skipped、human。独立验证产生结果，Worker 不能自证。                                                                                                                                           |
| `persisting since Attempt <seq>`          | 下一 Attempt 上下文给最新 FAIL 仍存在且跨连续验证 run 出现的失败名标注最早 Attempt；中途消失即重置，已关闭失败不重复。标准逐条显示 [pass]/[fail]/[inconclusive]/[skipped]/[human]，模型文本经脱敏与引用、总证据限制 8 KiB。                                                                                                 |
| `plan_invalid`                            | D85 验证 verdict reason：evidence 命令失败且输出命中 `planInvalidPatterns`，check / run 为 INCONCLUSIVE、交人处置、Task 保持 VERIFYING；其他 check 的确定性 FAIL 仍优先。不是 Worker 的修复失败。                                                                                                                           |
| `TaskSpec.role`                           | 可选的非空字符串标签（M2-09 / DEF-4）；提案、批准物化与 Task spec 保留它，不参与 provider 路由、角色权限或 skills 物化。省略时保持既有行为。                                                                                                                                                                                |
| `ProviderFilterReason`                    | `not_installed \| no_account \| not_certified \| disallowed \| tier_too_low \| account_cooldown`，按此顺序取首个命中原因（D57、D83）；`no_account` = macOS / Linux 未选中 Axiom 管理的对应 Codex / Claude 账号。                                                                                                                                |
| `RoleRouting`                             | `routing.roles.planner` / `routing.roles.worker` 的可选 `{ provider, model, effort }`（D82，2026-10-27）；角色模型优先于 `routing.models[provider]`，最后回退 `policy-default`（harness 默认模型，无写死型号）；角色指定了 provider、而实际选中的是另一家时不用角色的模型，从 `routing.models` 里选中的那一家起算，力度仍按角色取（D82 的 2026-11-28 修订，M3-09-4c-2d）。 |
| `Effort`                                  | `low \| medium \| high \| xhigh`；角色配置优先，Planner 默认 `high`，Worker 按风险：high → `high`，其余 → `medium`（D82）。                                                                                                                                                                                                 |
| `crossProvider`                           | `routing.crossProvider` 默认 `true`；Worker 在有至少两个合格 provider 时优先使用不同于 Planner 的 provider。Planner 来源先取已批准 PlanRevision 的 `provenance.actor`，再取最新 Planner AgentSpec；角色显式 provider 仍优先。只有一个合格 provider 时允许同家，选择理由与审计记录是否应用交叉（D82）。                      |
| `requireCertified`                        | `routing.requireCertified` 默认 `false`；打开后 provisional 组合在 `not_certified` 槽位过滤，V1 验收运行时打开（D57）。                                                                                                                                                                                                     |
| `attempt.launch_observed`                 | Claude `system/init` 的实际启动证据：harnessVersion、model、permissionMode、skills、plugins、mcpServers、apiKeySource；超出请求与 launchBaseline 的值另记 `attempt.launch_mismatch`（D83）。                                                                                                                                |
| `launchBaseline`                          | Claude 组合的可选、版本固定的 harness 启动基线：`harnessVersion`、内建 `skills` 名称与 `evidence` 路径；复制到 `requested.launchBaseline`，缺失时为 null 并记 `harness_baseline_missing`（D83，M3-08f）。                                                                                                                   |
| Axiom policy tier（`--managed-settings`） | Mission Claude 启动的 Axiom 策略层：Worker argv 传单行内联 JSON，Planner SDK 传 `managedSettings` 对象；模型不能覆写。文件路径形式会被 harness 静默忽略，不使用（D83）。                                                                                                                                                    |
| `harness_baseline_stale:<version>`        | `system/init` 的 Claude 版本（去掉 `(Claude Code)` 后缀）与记录的 `launchBaseline.harnessVersion` 不同的信息性 mismatch；升级需重新验证，运行时不自动重写基线（D57、D83、DEF-8）。                                                                                                                                          |
| `attempt.permission_denied`               | Mission Claude Planner 未被允许规则放行的工具提示由宿主自动拒绝的审计，带 toolName、固定 summary 与经 `redactContext` 脱敏后截断至 200 字符的 input 摘要：Bash 取 command（含 `=` 时整段省略），文件工具取 file_path，其余取输入 JSON 并隐藏环境字段；不记录完整输入或环境变量值（D63、D84）。                              |
| `axiom attempt mcp`                       | Axiom 的 stdio MCP 服务器 CLI 子命令，参数 `--mission <id> --attempt <id>`；复用注入的 Attempt 会话身份和 CLI RPC 客户端，不自行持久化。M3-08h 只供 Claude Planner 使用（D84）。                                                                                                                                            |
| `plan_propose`                            | Axiom MCP 工具，输入 `{ proposal: PlanProposal }`，唯一权威入口为既有 `axiom.plan.propose`；Claude 权限名为 `mcp__axiom__plan_propose`。结果为文本 JSON 的 `{ok:true,planRevisionId,status,taskCount,edgeCount}` 或 `isError:true` 的 `{ok:false,error:{code,message,issues?}}`（D84）。                                    |
| `turn_settled`                            | 结构化 Claude Planner 回合结束、但该 Attempt 无 `planner.proposed` 时的失败证据，写入 `planner.attempt_failed`（reason=`no_proposal`）；内核 `onTurnSettled` 每回合仅调用一次，优先 result，缺 result 时以 idle 为后备。Mission 状态不变（D84，恢复规则 c″）。                                                              |
| `PLANNER_RUNTIME_BUDGET_MINUTES`          | Planner 默认运行时长上限，30 分钟；仅在 `policy.budget.maxRuntimeMinutes` 未设置时使用，超限停止原因为 `runtime_budget_exceeded`，不改变 Worker 预算规则（D84、D60、D68）。                                                                                                                                                 |
| egress mode（harness 出站模式）           | `allowlist`：六个大小写 proxy 变量指向本机死端口，`NO_PROXY` / `no_proxy` 只放 harness 域与 loopback；`inherited-proxy`：宿主基础环境已有非空 proxy，保留原样，仅记录、不强制阻断（DEF-46）。Codex 终端通道 Planner 另记 `unpinned-terminal`，没有环境 pins（D83 ⑥，M3-08g）。                                              |
| `AXIOM_EGRESS_BLACKHOLE_URL`              | 验证者从 Axiom 自身进程环境指定的 loopback HTTP 录制代理地址，替换默认 `http://127.0.0.1:9`；只接受 `http://127.0.0.1:` / `http://localhost:` 开头且实际目标为该 loopback host 的无凭据 URL。使用时记入 `overrides`；已有 proxy 时不使用。                                                                                  |
| `AXIOM_EGRESS_NO_PROXY`                   | 验证者从 Axiom 自身进程环境指定的 `NO_PROXY` / `no_proxy` 原文替代值；空字符串表示无放行域，供录制全部 harness 出站。使用时记入 `overrides`；已有 proxy 时不使用（D83 ⑥）。                                                                                                                                                 |
| `endpointProfile`                         | `subscription`（V1）：用户在 harness 中已有的登录或自行配置的凭据；进入 AgentSpec 的内容寻址，不包含凭据本身（D57）。                                                                                                                                                                                                       |
| `caller_not_desktop`                      | 人工动作（`desktop_only` 方法）收到非桌面应用的调用（本机 CLI、配对设备或无法认定）时的拒绝码（D78）。                                                                                                                                                                                                                      |
| `caller_not_permitted_for_agent`          | 宿主已解析为 Axiom Attempt / Planner / Reviewer dispatch 的会话调用非 `workspace` 方法、Agent 审批 / 回答或创建 Run / Worker / Orca Task 时的第二层拒绝码（D78）；不替代桌面传输边界。                                                                                                                                      |
| `authority.refused`                       | 调用方守卫拒绝动作且宿主会话能关联 `attempt_bindings` 时追加的审计事件；归属该 Mission / Task，记录 `method`、`callerKind`、`attemptId`（D78）。                                                                                                                                                                            |
| `workerPosture`                           | `sandboxed`（默认：`workspace-write`、网络关闭、审批桥）\| `bypass`（只作 policy 显式后备，`third_party` 仓库不可用）（D63 当前全文）。                                                                                                                                                                                     |
| `repositoryTrust`                         | `own`（默认）\| `third_party`：第三方仓库只许 sandboxed 姿态的 Worker（D63 当前全文）。                                                                                                                                                                                                                                     |
| `threshold_not_supported`                 | 提案或 policy 里出现 `VERIFIED` 依赖阈值时的错误码（V1 只支持 `INTEGRATED`，D69 修订）。                                                                                                                                                                                                                                    |
| `integration_merge`                       | 集成失败后修复 Attempt 的基线：CONFLICT = 当前集成基线 + 预合并的旧候选，FAILED = 失败批次的合并 commit（D79）。                                                                                                                                                                                                            |
| `scope_extended`                          | 集成失败的修复需要动 Task scope 之外、但当前 PlanRevision 已授权某个 Task 写的文件时，写进该 Attempt AgentSpec 的扩展与审计（D79）。                                                                                                                                                                                        |
| `approval_denied` / `delivery_denied`     | 批次 Approval 被拒时 Task 的 BLOCKED 原因（D79）/ 交付 Approval 被拒时 Mission 的 BLOCKED 原因（D70）。                                                                                                                                                                                                                     |
| `pauseMode`                               | `drain`（默认）\| `stop`：Mission PAUSED 时运行中 Attempt 的处理（D70）。                                                                                                                                                                                                                                                   |

### Interrupted Attempt（M3-06-2a，D88 / D68）

- **Failure**：`{class, retryable, source, resetsAt?, window?}`；class 为 `usage_limit | provider_error | transport_error | permission_error | validation_error | unknown`，source 为 `structured | text | absent`。`resetsAt` 仅适用于 usage_limit，ISO datetime；window 为 `session | weekly | weeklyModel | credits`。当前无可靠 transport_error 信号，不产生此类。
- **`settlement.kind: interrupted`**：环境中断，非新的 Attempt 生命周期；计数撤销 admission 的一次 increment，seq 不回退。`failed` 保持工作性失败路径。`RUNNING → NEEDS_FIX(interrupted) → READY(retry_after_interruption)` 在同一事务完成，不因环境中断耗尽重试预算。
- **`BLOCKED(environment)`**：不可重试的中断或第三次连续中断，前态 NEEDS_FIX；宿主归因到该 Attempt 的 typed BLOCKED 消息含 `{reason: environment, paths: []}`。Worker 参数仍只许 blocked_by_scope / candidate_already_correct / cannot_reproduce。桌面 `axiom.task.adjust` 恢复并记录 blocked.resolved。
- **`backoff`**：Scheduler skip reason；最新 seq 的 attempt.continue 为 pending 且 dueAt 在未来时跳过。due / absent / running / done / failed / retired 均不阻塞。
- **Account cooldown / 账号冷却**（M3-06-2a-2，D88）：当前选中账号仍有 Task 正在等待的 usage_limit continuation（pending、未来 dueAt、Task READY、无更新 Attempt）时，该 provider 不接新 Worker Attempt，跨 Mission 生效，取最晚 dueAt。账号 key 为 provider 与启动账号 home 路径的单向摘要；不持久化新的账号状态。
- **`account_cooldown`**：ProviderFilterReason 的最后一项，仅 Worker 且其它过滤全部通过时生效；无替代 provider 时 Task 保持 READY，拒绝证据附 `accountCooldown: [{provider,until}]`；Planner 不受影响。
- **Interrupted `skippedAttempts`**：没有可用保全快照时，基线回溯跨过 interrupted 并保留 failure class；有保全审计则说明未采用的原因，无审计则保持原先未携带工作说明。仍保留底层失败 Candidate 的验证证据。
- **Preserved snapshot / 保全快照**（M3-06-2b，D88 / D64）：headless Attempt 未提交而以 interrupted / failed 退出，或恢复观察到进程退出 / 内核 stopped / runtime-budget stop 确认 stopped / 下述重启丢失 daemon 结论后，宿主用私有 index 捕获的不可变 commit，保存在 `refs/axiom/preserved/<taskId>/<seq>`。不移动 Attempt branch，不是 Candidate、Submission 或验证通过；`attempt.preserved` 记录 preserved / empty / unavailable 及原因。
- **停止后的保全顺序**（M3-06-2b-2，D88 2026-11-11 修订）：stop → 宿主证明进程已退出 → preserve → settle；M3-06-2b-3 另接受下述内核 terminal_missing 结论，随后仅在新工作树、新会话继续。`stop_unknown` 既不保全也不结算；其后的 Axiom abandonment 不证明退出，仍不保全。除该明确例外外，内核 failed / abandoned、取消、TUI 与 Planner 没有新增保全。
- **重启丢失 daemon / `terminal_missing`**（M3-06-2b-3 / M3-06-2b-4，D88 2026-11-11 修订 ③、2026-11-14 修订）：非 Planner 的 headless Attempt 自己的 worker 行为 `abandoned` 且 stage 为 `terminal_missing`、runtime_epoch 不同于当前 runtime（包括 null）时，无论 exit-code 是否存在或包含整数，恢复先保全，再原子写 `attempt.failed {reason: terminal_missing, lastError, failure: {class: unknown, retryable: true, source: absent}, evidence: runtime_restarted, settlement: {kind: interrupted}, exitMarker?: integer}`、可用捕获的 `attempt.preserved` 与 interruption 结算（退款、等待阶梯、连续三次上限均复用）。`exitMarker` 仅在 marker 含退出路径接受的整数时写入，是可选的证据字段；没有 marker 或内容不合规则时审计与原来相同，不加 `exitCode`。它不是原地续的退出证据，后继仍用新工作树、新会话。V1 即使 marker=0 且报告完整也不收 Submission，保全后交下一次 Attempt；已自行失败的 Attempt 在 daemon 丢失后也会得到一次不计数的重试。退出路径若先于内核结论提交结算，保留该结算（非零的普通失败仍计数）；若内核结论抢先关闭 dispatch，该次退出结算失败，下一轮再按本规则处理。`attempt.failed.reason: terminal_missing` 是审计原因，不是新增生命周期。后继的保全基线携带 runtime_restarted 证据；无可用快照时按 interrupted 前驱回溯。当前 runtime、Axiom 的 stage=abandoned、failed、pending stop 后的 stopped、TUI、Planner 仍沿旧路；不再次操作内核或释放资源。
- **`kernel_stopped`**：`attempt.stopped.reason`；恢复发现内核已回报 stopped，但 Axiom 尚未记录其停止结算（含停止后崩溃的重放），与结算同事务补写；headless / TUI 均适用。它不改变 `attempt_stopped` 的结算原因或计数。保全基线新增 `{kind: stopped, reason}`，后继被告知停止前的方向可能错误或卡住，必须先复核。
- **接着做**：后继 Attempt 从最近可用保全 commit 创建新工作树，先检查继承工作再继续；当前 Task scope 与秘密扫描决定可用性。不是恢复 harness session，也不表示接受前驱的做法；最终 Candidate 对集成基线的全部变化仍须独立验证。
- **Handoff records / 交接记录**：宿主从该 Attempt 自己的 headless event stream 选取、脱敏和限长的最近消息、shell 命令及结果，加上该 Attempt 自己的 Git 变化。存为 `AttemptSettlement` 创建、关联 Task / Attempt 的 JSON `log` Artifact；作为线索引用，不是模型总结或指令，不以 `handoff` / `worker_report` Artifact 传播给下游 Task。

### 原地续（in-place continuation，M3-06-2c / D88）

**原地续**：新的 Attempt 接管外因打断的前驱工作树，在自己的分支上恢复同一个 Codex 会话；快照和旧分支仍为证据。只接受宿主的退出硬证据与未改变的工作树、Agent、账号、合同和有实验证据的 harness 版本。**continuation prompt（续作提示）**是恢复会话的短提示，重申新 Attempt 身份、原任务、结束方式、工作树与提交约定；完整当前合同仍在 `.axiom/prompt.md`。

启动审计 `session.strategy` 为 `resumed_in_place`（附 `id, originSeq, fromSeq`）或 `fresh`（附首个不满足规则的 `reason`）。reason 顺序：`not_interrupted`、`resume_refused`、`no_exit_evidence`、`snapshot_unusable`、`agent_changed`、`capability_unproven`、`account_changed`、`contract_changed`、`session_unknown`、`session_record_missing`、`worktree_changed`；读取异常或超时为 `evidence_unreadable`。首个 Attempt、TUI 和 Planner 没有 session 字段。

**resume_refused**：请求原地续的运行在任何 `thread.started` 之前退出。仍结算为 `interrupted` 并退款，立即安排新工作树、新会话的下一次 Attempt，连续中断计数不增加。恢复运行的退出审计 `sessionContinued` 表示事件流是否报告请求的会话 id，`usageScope: session` 表示用量为整个会话累计值。

### Effect outbox（M3-06，D87 / DEF-48 ①）

- **Effect / 副作用**：与命令的权威状态在同一事务写入 `axiom_effects` 的持久化执行请求；执行器仅在提交后、事务外执行。不是新的 Task / Attempt 生命周期。
- **Effect outbox / 副作用发件箱**：Control Plane 的持久化副作用出口；v0 每个 `(kind, missionId)` 同时最多执行一个条目，不同 lane 独立。单进程持有数据库，租约按进程 epoch 识别，无时间过期。
- **Effect kinds**：`attempt.dispatch`（key = `<taskId>/<seq>`，一个 Attempt 恰有一个 dispatch）；`verification.enqueue`（key = VerificationRun id，只唤醒既有验证队列）；`attempt.continue`（key = 被中断的 `<taskId>/<seq>`，严格 payload `{taskId,seq,chain,failureClass,resetsAt?,account?:{provider,key}}`，请求该 Mission 的 Scheduler round；usage_limit 还唤醒其它所有 EXECUTING Mission）；`integration.apply`（key = Candidate id，严格 payload `{taskId,candidateId}`，合并执行器，M4-1b；入队方是 Scheduler 每一轮里的 `requestIntegrations`，M4-2b）；`mission.finalize`（key = Mission id，payload 是没有键的严格对象，收尾执行器，M4-6a；入队方是 Scheduler 每一轮最先调用的 `requestFinalization`）。
- **Continuation**：chain 从 1 起，前一个 seq 的 effect 无论状态均计入；第三次直接 BLOCKED，无 effect。有效 reset 为 `now < resetsAt ≤ now + 8 days`，dueAt = reset + 60 s；否则用 1 / 5 / 15 min ladder（第三档仅留给未来提高连续次数上限）。重启保留等待；执行器检查 EXECUTING / READY / 无更新 Attempt，失败重试 1 s / 5 s、最多三次，旧租约 retry。task.adjust 同事务 retire pending continuation，审计 `effect.retired {reason: superseded_by_task_adjust}`；retired 前驱仍计入 chain。
- **Effect status**：`pending`（等待 dueAt）→ `running`（已租用）→ `done`（执行器完成）、`pending`（延后 / 有界重试）、`failed`（失败次数耗尽）或 `retired`（重启后无法安全重放，或人工调整取代 continuation）。`attempts` 只计抛出的执行失败，`later` 和 boot retry 不增加它。
- **`effect.failed`**：`EffectOutbox` 对 `effect` 记录 `{ kind, key, attempts, lastError }`；错误通过 `redactContext` 脱敏且最多 2,000 字符。
- **`effect.retired`**：`EffectOutbox` 对 `effect` 记录 `{ kind, key, reason }`；在途启动无绑定而内核已有未绑定 dispatch 时 reason 为 `dispatch_outcome_unknown`，交回既有 orphan 规则结算。
- **Effect read surface**：`axiom.effect.list { missionId, status? }`（`read`）；CLI `axiom mission effect list --mission <id> [--status <s>] [--json]`。

## 5. 消息类型与 Orca 映射（D9）

| Axiom 类型        | 谁可发                | 典型接收者                     | Orca `messages.type`（仅路由） | 说明                                             |
| ----------------- | --------------------- | ------------------------------ | ------------------------------ | ------------------------------------------------ |
| `INFORM`          | Worker、Control Plane | 受影响 Task 的订阅者           | `status`                       | 状态/兼容性变化                                  |
| `REQUEST`         | Worker                | MissionController              | `escalation`                   | 资源、权限、Control Plane 动作                   |
| `QUESTION`        | Worker、Control Plane | 人类（经 MissionController） | `question`（+ decision gate）  | 阻塞性问题                                       |
| `DECISION`        | Control Plane         | 依赖该 Decision 的 Task        | `status`                       | 决策通知；正文在 `decisions` 表                  |
| `BLOCKED`         | Worker                | MissionController              | `escalation`                   | 无法继续                                         |
| `HANDOFF`         | Worker                | 下游 Task/Agent                | `handoff`                      | 产物与责任交接                                   |
| `REQUEST_SUBTASK` | Worker                | MissionController              | `escalation`                   | 请求新范围工作；由 Control Plane 校验后创建 Task |
| `SUBMISSION`      | Worker                | VerificationService            | `worker_done`（经 Axiom 结算） | 不可变候选 + 报告                                |

- DEF-21 ④（V1）：QUESTION 只交人，不向运行中的 Worker 提问；QUESTION / REQUEST / BLOCKED / REQUEST_SUBTASK 等 Control Plane 专属类型只投递 `run:<runId>`，INFORM / HANDOFF 仍按 M2-06a 投 Control Plane 与 sender Task 直接下游最新且 dispatched 的 Attempt（非空 `related.taskIds` 替换默认受众）。严格 Attempt 参数拒绝 `to`；Worker 不能自选收件 Worker。
- `payload.axiom.type` 持久化产品类型；每条消息必须带 missionId 与相关 taskId / attemptId / decisionId / artifactId。
- `merge_ready`、`dispatch`、`decision_gate` 不允许由 Worker 发出；`heartbeat` 是执行内核 liveness 信号，不是产品消息类型。
- Worker CLI 命令统一挂在 `axiom attempt <verb>` 下：`axiom attempt submit | ask | blocked | handoff | inform | request | request-subtask | check`（`check` 读取自己的 mailbox）。不用顶层 `axiom check`——Orca CLI 已有顶层浏览器命令 `check`（`src/cli/specs/browser-basic.ts`）。调用方身份由宿主核实（D73：终端 / pane / Orca session，不接受命令行指定）；人做的决定不经 CLI，只接受桌面应用（D78）。
- Worker 在 Attempt 运行中提问走 `axiom attempt ask`（Orca `ask` / `question_threads`）；Orca decision gate 只用于**没有活跃 Attempt** 的 Task 级阻塞（`createGate` 在 supervised worker 活跃时会拒绝）。

## 6. Orca 术语对照

| Orca 术语                                                            | 在 Axiom 中                                                                                                                                                                                                                                       |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Run                                                                  | Mission 的容器与 mailbox（`run:<runId>`）；`runs` 表无 status，Mission 状态在 `missions` 表                                                                                                                                                       |
| coordinator                                                          | 已退役的 LLM 协调者概念；Axiom **不使用**，由 MissionController 消费 run mailbox                                                                                                                                                                  |
| dispatch / DispatchContext                                           | Attempt                                                                                                                                                                                                                                           |
| worker / worker_dispatches                                           | Attempt 的受监督进程                                                                                                                                                                                                                              |
| caller identity（`RpcCallerIdentity`、`OrchestrationSessionCaller`） | 宿主按传输层与注入的会话认定调用方：`desktop` / `local-cli` / `paired-device`；Attempt 动词另按终端 / pane / Orca session 与进程代次核实（D73）；人做的决定只接受 `desktop`（D78）                                                                |
| decision gate                                                        | 仅承载无活跃 Attempt 时的 Task 级 QUESTION 阻塞；不是 Approval                                                                                                                                                                                    |
| `ask` / question_threads                                             | Attempt 运行中的 QUESTION 通道                                                                                                                                                                                                                    |
| session party / 合成 session id（D14）                               | Control Plane 参与 orchestration 的身份：每个 Mission 一个符合 `isOrcaSessionId` 格式的合成 Orca session id，作为 Run coordinator 与 `session:<id>` mailbox 地址；进程内直接构造 `OrchestrationSessionCaller`，dispatch creator `{kind:'system'}` |
| party（#22555）                                                      | Orca 对 caller/target 的统一表示 `{address, terminalHandle, paneKey, orcaSessionId}`；PTY agent = 终端（handle + pane），结构化会话 = Orca session id                                                                                             |
| federation / `--on <environment>`                                    | 远端放置；V1 之后                                                                                                                                                                                                                                 |
| child worktree                                                       | 每个 Attempt 一个                                                                                                                                                                                                                                 |
| heartbeat                                                            | 执行内核 liveness 信号                                                                                                                                                                                                                            |
| `merge_ready`                                                        | Axiom 中禁止 Worker 使用                                                                                                                                                                                                                          |
| `Project`                                                            | 仓库/provider 身份；与 Mission 无关                                                                                                                                                                                                               |
