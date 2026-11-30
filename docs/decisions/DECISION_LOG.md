# Axiom 决策日志（Decision Log）V1

更新日期：2026-10-25
状态说明：`ACCEPTED` = Henry 已拍板；`PROPOSED` = 审查中提出、设计 v1.1 已按此撰写、**等待批准**；`REJECTED` = 提议被否决（保留记录）；`SUPERSEDED` = 被后续决策取代。带字母后缀的条目（如 D6a、D7a）是对已拍板决策的修正提议。修订行：带 Henry 引语的为已批准；验证者撰写的修订行是实施细则，以所属条目的"当前全文"或下一次 Henry 审阅为准；2026-10-25 起新写的修订行在括号里注明"已批准"或"待批准"。
本日志是「Decision 需有出处、备选、理由与取代规则」这条规则在文档层的落地；代码里的 `decisions` 表应从这里的条目起编号。
延期到某个触发点再决定的事项登记在 `DEFERRED.md`（里程碑出口检查必须核对）。

---

## D1 · 顶层对象改名为 Mission，RPC/CLI 使用 `axiom` 前缀 — ACCEPTED

**背景**：Orca 已存在 `project.list` / `project.update` RPC、`orca project` CLI 与 `Project` 类型（仓库/provider 身份）。设计 V1 §16 拟新增的 `project.*` 方法会因重名在启动时抛 `duplicate_rpc_method`，且概念与 Orca 的 Project 混淆。
**备选**：(a) 保留 Project 一词、只加 `axiom.` 前缀；(b) 顶层对象改名，彻底避开；(c) 用 `cp.*` 前缀。
**决定**：(b)。顶层对象 = **Mission**；RPC 命名空间 `axiom.mission.*`、`axiom.plan.*`、`axiom.task.*`、`axiom.attempt.*`、`axiom.verification.*`、`axiom.integration.*`、`axiom.approval.*`、`axiom.decision.*`、`axiom.artifact.*`（术语表 §1 另扩展 `axiom.goal.*`、`axiom.message.*`、`axiom.policy.*`）；CLI 为 `axiom …`。产品代号 **Axiom**（D17 已确认）。
**理由**：与 Orca 概念零重叠；Mission 语义（有目标、需完成证据）贴切；源码核查 Mission 仅出现在 macOS「Mission Control」快捷键文案中。
**后果**：两份文档全文替换域对象 Project → Mission；用户的代码仓库统一称「repository / 仓库」；UI 不使用「Mission Control」作为标签以免与 macOS 混淆；章程原 §5 标题改为「产品使命」。
**取代规则**：无（代号已由 D17 定案）。

## D2 · Task 的项目级权威状态放在 side table `task_stages` — ACCEPTED

**背景**：Orca `tasks.status` 是 CHECK 枚举（`pending/ready/dispatched/completed/failed/blocked`），改枚举需重建表并影响降级；`worker_done succeeded` 会把 Task 置 `completed` 并在同一事务 `promoteReadyTasks` 解锁依赖任务。设计 V1 §6.2「两套投影、稳定后再看」与不变量 6 相抵触，且不接管 readiness 会违反不变量 4/8。
**备选**：(a) side table 为权威；(b) 迁移改 CHECK 枚举、单表单状态；(c) 维持原文。
**决定**：(a)。新表 `task_stages`（字段 `stage`，审查报告中曾称 delivery stage；改名是为了把「delivery」一词留给 Mission 级的最终交付：`DEFINED → READY → RUNNING → SUBMITTED → VERIFYING → VERIFIED → INTEGRATION_READY → INTEGRATED`，旁路 `NEEDS_FIX / BLOCKED / CANCELED`）是**唯一**项目级权威；Orca `tasks.status` 降为「Attempt 执行投影」，`completed` 语义 = 「Attempt 已结算」，任何 UI/CLI 不得把它显示为「完成」。
**理由**：符合上游「只加不改」惯例（`attempt_observation_facts` 先例）；不破坏 schema 降级；满足不变量 6。
**后果**：readiness 由 MissionController 按 task stage 计算（见 D10）；`orchestration.taskUpdate` 对 Axiom 管理的 Task 需拒绝直接改 status；UI 投影层需要 stage → 展示文案的映射。
**取代规则**：V2 若决定合并为单状态，需新 Decision 并附迁移与降级方案。

## D3 · 集成失败时原 Task 的处理规则 — SUPERSEDED（由 D79 取代，2026-10-25）

**决定**：
- 文本冲突（git 无法自动合并）→ 原 Task 回 `NEEDS_FIX`，新 Attempt 的 ContextPackage 携带冲突证据（本质是 rebase 任务）；
- 合并成功但集成树回归失败（跨任务语义冲突）→ 新建 `FIX_TASK`，相关 Task 保持 `INTEGRATION_READY` 并对 FIX_TASK 加依赖；
- 两种情况下原候选一律标记 `SUPERSEDED`，不得再次入队。
**理由**：文本冲突只涉及单个候选，重做最省；语义冲突涉及多个已验证候选，作废它们会浪费验证证据，用新 Task 修复更可审计。
**修订提议（2026-10-21，端到端流程复审 L4，Henry："都记下来"；M4 集成 brief 定稿前批准）**：FIX_TASK 的执行合同补全——现文"相关 Task 保持 INTEGRATION_READY"与"原候选一律 SUPERSEDED"合在一起意味着该 Task 没有 ACTIVE 候选可集成，归宿要写明：① FIX_TASK 的 Attempt 基线 = 失败批次的合并树（保留的 `axiom/integrating/<batchId>` 临时分支 HEAD），不是集成基线，否则失败无法复现；② FIX_TASK 的 `allowedPaths` = 相关 Task scope 的并集 ∪ 回归失败证据指出的文件（Control Plane 从失败测试与堆栈推导，Replanner 可扩，随 MINOR_ADJUSTMENT 审计）；③ FIX_TASK 的候选 PROMOTED 时，其合并树已包含的那些被 SUPERSEDED 候选所属的 Task 一并 → `INTEGRATED`（批次记录 `includedCandidates[]`，Task 的 INTEGRATED 审计指向该批次），不再各自入队；④ FIX_TASK 重试耗尽 → 相关 Task 回 `NEEDS_FIX`（从各自上一候选继续，D64）并 replan 分级。


**修订（2026-10-25，已批准：Henry "按建议"）**：V1 由 D79 取代——单候选批次的 `CONFLICT` 与 `FAILED` 都回原 Task `NEEDS_FIX`（FAILED 从失败批次的合并 commit 继续），FIX_TASK 只用于没有肇事候选的 Mission 级失败；上面的修订提议撤回。多候选批次的部分失败见 DEF-24。

## D4 · 候选 commit 由 Control Plane 在提交时生成快照 — ACCEPTED

**决定**：Worker 发出 `SUBMISSION` 后，Control Plane 在该 Attempt 的 worktree 上生成快照 commit（若工作区 clean 且 HEAD 已含全部改动则直接采用 HEAD），并以该 commit / tree hash 作为唯一不可变候选身份写入 Submission。
**理由**：不依赖各 provider 是否自行 commit；保证 VerificationRun 与 IntegrationBatch 绑定同一不可变对象；防止 Worker 提交后继续改动工作区。
**后果**：Attempt worktree 在结算后进入只读/保留状态直至候选 `SUPERSEDED` 或 Task `INTEGRATED`。

## D5 · V1 集成批次固定 size = 1 — ACCEPTED

**决定**：每个 IntegrationBatch 只含一个候选，按队列顺序串行应用；多候选批次留到 V1 之后。
**理由**：先把闭环跑通；避免批内部分冲突时的回退策略复杂度。
**取代规则**：引入多候选批次时须定义「部分冲突」策略并新开 Decision。

## D6 · 分支模型 — ACCEPTED

**决定**：
- 集成基线分支：`axiom/integration/<missionId>`，由 IntegrationController 独占写入；
- Attempt 分支：`axiom/attempt/<taskId>/<attemptId>`，在 child worktree 中从当前集成基线创建；（已由 D6a 取代）
  **修正（D6a，ACCEPTED Henry 2026-10-17）**：dispatch id（≡ attemptId）由 Orca 在 `createDispatchContext` 时铸造，晚于 worktree 与分支创建，因此分支名改为 `axiom/attempt/<taskId>/<seq>`（seq = 该 Task 的 Attempt 序号，Control Plane 递增），`attempt_bindings` 记录 `dispatch_id ↔ seq ↔ branch`；集成临时分支 `axiom/integrating/<batchId>`。
- promotion = 将集成基线合入用户指定的目标分支（默认仓库默认分支），按 policy 需 Approval；（措辞已由 D6a 修正）
  **修正（D6a 续，ACCEPTED Henry 2026-10-17）**：术语表把两件事分开——批次 promotion（`PROMOTED`）= 集成基线 ref 前进到批次合并 commit；**Delivery** = 集成基线合入目标分支（`axiom.mission.deliver`），按 policy 需交付 Approval。
- 目标分支与集成基线都属于「受保护分支」：Worker Attempt 不得直接合入。
**理由**：与指令「不得从 Worker Attempt 直接合入受保护的集成或主分支」一致；分支名前缀便于清理与识别。

## D7 · Approval 独立存储于 `approvals` 表 — ACCEPTED

**背景**：Orca `decision_gates` 的 `resolveGate` 不校验 resolution 是否在 `options` 内、无 pending-only 守卫、不记录 resolver 身份与过期；`createGate` 会把活跃 dispatch 标 `completed` 并把 Task 置 `blocked`。
**决定**：新建 `approvals` 表（action kind、scoped inputs hash、risk、requested_by、expires_at、resolver、resolution、outcome、executed_at）；Orca decision gate 仅用于 `QUESTION` 类阻塞。
**修正（D7a，ACCEPTED Henry 2026-10-17）**：映射核查发现 `createGate` 在 supervised worker 活跃时会拒绝，因此 gate 只能承载**没有活跃 Attempt** 的 Task 级 QUESTION（Planner/人类澄清）；Worker 运行中的提问走 `axiom attempt ask` → Orca `question_threads`。
**理由**：Approval 必须绑定精确动作与有效期，gate 的语义与守卫都达不到。

## D8 · V1 范围 = M0–M4 + M5 抽象层 — ACCEPTED

**决定**：V1 包含 M0（隔离）、M1（Mission Facade）、M2（Planning 与 Agent Factory）、M3（Independent Verification）、M4（Controlled Integration），以及 M5 中的：`DecisionEngine` 接口与 RulesEngine 基线实现、replan 分级触发（`NO_REPLAN / MINOR_ADJUSTMENT / MAJOR_REPLAN`，由规则判定）、`MAJOR_REPLAN` → Replanner 提出新 PlanRevision → 人工/policy 批准 → 旧 revision `SUPERSEDED` 的完整流程。放到 V1 之后的是：Jev 或其它学习型 DecisionEngine provider 的实验、基于历史表现/成本的 provider 路由学习、M6 remote/federation/mixed-version 验证。
**理由**：章程 Objective 7 与量化指标（「所有重大 Plan 变化产生新的 PlanRevision」）要求 V1 具备重规划闭环；可替换性只需接口 + 基线即可证明。

**修订（2026-10-25，已批准：Henry 2026-10-25："可以，我同意"；D82 重申）**：V1 的重规划只保留人发起的 `MAJOR_REPLAN` 闭环——人改 Goal，或在待处理项（如 `BLOCKED(retry_budget_exhausted)`）里选"重新规划" → Replanner 提出新 PlanRevision → 人批准 → 旧 revision `SUPERSEDED`（继承 / 取消 / 重绑规则不变）；由规则或 DecisionEngine 自动分级并进入 `REPLANNING` 放到 V2（DEF-36）。Control Plane 的确定性动作照常记 `MINOR_ADJUSTMENT` 审计。M5 的 V1 部分收窄为人发起的 replan 闭环 + DecisionEngine 可替换性测试（接口与 RulesEngine 已在 M2）。

---

## D9 · 消息类型映射：产品类型放 payload，不改 Orca CHECK 枚举 — ACCEPTED（Henry 2026-10-17）

**背景**：`messages.type` 有 CHECK 约束（九种 Orca 类型）；新增枚举需迁移重建表。
**决定**：Axiom 八种类型作为 `payload.axiom.type` 持久化，`messages.type` 只用于路由语义，映射见术语表 §5；`merge_ready` 在 Axiom 中不允许由 Worker 发出（发出即拒绝）。
**理由**：零 schema 变更、保留 Orca 的 mailbox / 唤醒 / 幂等机制；产品语义仍可查询（payload 为 JSON）。
**风险**：按产品类型过滤需要 JSON 查询或额外索引表；如成为瓶颈再迁移。

## D10 · Orca `tasks.deps` 对 Axiom 管理的 Task 保持为空，DAG 只存于 Axiom 边表 — ACCEPTED（Henry 2026-10-17）

**背景**：Orca `promoteReadyTasks` 只看 `tasks.deps` 与 `completed`，会在上游仅「提交」时把下游置 `ready`。
**决定**：Axiom 创建 Orca Task 时 `deps = []`（Orca 侧立即 `ready`，仅表示「可被派发」这一必要条件）；依赖边存于 `mission_task_edges`；MissionController 的 Scheduler 是 Axiom Task 的唯一派发者，按 task stage 判断 READY；对 Axiom 管理的 Task，直接 `orchestration.workerStart` / `dispatch` 需被 admission 校验拒绝。
**理由**：不与 Orca 的提升逻辑打架；readiness 权威单一。

## D11 · Worker ↔ Control Plane 通道 = `axiom` CLI → `axiom.*` RPC，复用 Orca dispatch capability — ACCEPTED（Henry 2026-10-17）

**决定**：Worker 侧命令 `axiom attempt submit | ask | blocked | handoff | inform | request | request-subtask | check`（命令形状由 D16 定为 `axiom attempt <verb>`），直接调用 `axiom.attempt.*` RPC；RPC 层复用 Orca 的 `--dispatch-capability` 校验（`hasLifecycleAuthority` + capability hash + `consumer_generation` 栅栏 + `mutation_receipts` 幂等）；Control Plane → Worker 的回复仍通过 Orca `dispatch:<id>` mailbox 投递以复用唤醒/nudge 机制。不引入 MCP server。
**理由**：Orca 已有 stale/duplicate/unauthorized 拒绝码，正好满足章程的两条量化指标；避免第二套认证。
- **修订（2026-10-22，D73，Henry："D73 B"）**：上游 `9afd1101ff` 删掉了 dispatch capability。Worker 认证改为复用宿主核实的 worker 身份：调用方终端 / pane / Orca session（宿主注入，不接受命令行指定）→ Dispatch → `process_incarnation`，加上游 `worker-report-admission.ts` 的同一条报告规则与另一编排方栅栏；Axiom 不重建令牌，命令里不再有 `--dispatch-capability`。`hasLifecycleAuthority`、`consumer_generation` 栅栏与 `mutation_receipts` 幂等照旧。

## D12 · Axiom 代码放独立强类型模块，不进入 `@ts-nocheck` 的 `orca-runtime-*.ts` — ACCEPTED（Henry 2026-10-17）

**背景**：约 150 个 `orca-runtime-*.ts` 非测试模块中 137 个 `@ts-nocheck`。
**决定**：Control Plane 代码位于 `src/main/axiom/`（或等价目录），仅通过 RPC 方法注册与 service 边界接入 runtime；禁止在 `@ts-nocheck` 文件内新增 Axiom 逻辑。

## D13 · 文档语言与文件落位 — ACCEPTED（Henry 2026-10-17；M0 期间已按此落位）

**决定**：章程、架构、术语表、映射参考、决策日志为中文（英文术语保留）；`docs/PROJECT_CONSTITUTION.md` 与根 `AGENTS.md` 为英文（面向所有 AI 贡献者，与上游一致）。Claude Project 文档名 → 仓库路径：
`project-charter-v1.1.md → docs/PROJECT_CHARTER.md`；`architecture-v1.1.md → docs/ARCHITECTURE.md`；`glossary-v1.md → docs/GLOSSARY.md`；`project-constitution-v1.md → docs/PROJECT_CONSTITUTION.md`；`agents-md-v1.1.md → AGENTS.md`；`orca-mapping-v1.md → docs/reference/orca-mapping.md`；`decision-log-v1.md → docs/decisions/DECISION_LOG.md`。
## D14 · Control Plane 以 session party 身份调用 Orca 运行时 — ACCEPTED（Henry 2026-10-17；按基线 3eb1adec2 修订；M1 首个任务做映射核实）

**背景**：Orca 上游 #22555（已包含在冻结基线中）把所有 caller/target 统一解析为一个 orchestration party `{address, terminalHandle, paneKey, orcaSessionId}`（`src/main/runtime/orchestration/orchestration-party.ts`、`orchestration-caller-identity.ts`）；Run 绑定键是 pane key **或** Orca session id（`hasRunBindingKey`）；`createRun` 已接受 `coordinatorOrcaSessionId` 且 handle/pane 可为 null（`db/runs/run-create.ts`）；session caller 在 RPC 入口即被解析，`worker-start` 等动词对 session caller 不再要求 `from`。Axiom 的 Scheduler 是服务，不是终端。
**决定**：Control Plane 作为 **session party** 参与 orchestration——为每个 Mission 铸造一个符合 `isOrcaSessionId` 格式的合成 session id（不以 `term_`/`structworker_` 开头，不对应真实 agent 会话），用它 `createRun({coordinatorHandle: null, coordinatorPaneKey: null, coordinatorOrcaSessionId})`；Control Plane 在进程内直接构造 `OrchestrationSessionCaller`（`workspaceId` = Mission 仓库工作区），经 service 边界调用 `startLocalWorker` 等，不走 env 注入、不走参数声明（`resolveDeclaredCallerParty` 会拒绝以参数声明的 chat 型 caller，进程内路径不受此限）；dispatch creator 用既有 `{kind:'system'}`（`db/dispatch-depth.ts`，深度恒为 1）；`workerStart` 仍需 additive 增加可选的直供 `worktreeId` / `branchNameOverride`（D6a）。
**风险**：`resolveOrcaSessionParty` 把未记录为 structured worker 的 session id 视为 chat（`terminalHandle: null`）——作为 Run coordinator 与 mailbox 地址（`session:<id>`）可行，但任何依赖 handle 的路径（如旧式 mail 键）需要逐一核实；合成 id 必须持久化在 `missions` 表并在重启后复用，否则 Run 绑定失效。
**核实（M1-01，2026-10-17，`.axiom-work/verifications/M1-01-1.md`）**：核心成立——合成 id（推荐 `axiom-mission-<uuid v4>`）无需 session record 即解析为 chat party，可持有 Run（handle/pane 为 null）、物化 `deps=[]` 的 Task、以 `consumer_generation` 栅栏消费 `run:<runId>` 投递并在文件库重开后续接；5 个 `src/main/axiom/kernel-contract/*.test.ts` 把这些内核行为钉住。限定：RPC 入口的 session 解析要求真实 session record 与 lease，合成 id 走不了（设计如此，只在进程内构造 caller）；现有 `startLocalWorker` 还不是 D14 适配器（`params.from` 必填且 session 地址得到 `{kind:'session'}` creator、preamble 仍是旧协议、worktree lineage 把 `from` 当终端），M2 以 service-only additive 入参补齐（`dispatchCreator`、`worktreeId`、`branchNameOverride`、`preambleBuilder`、`dispatchMaxDepth`、`callerIdentity`，见 `orca-mapping.md` §4a）。`createRun` 自带 `BEGIN IMMEDIATE`，与 `runLifecycleWriteTransaction` 的组合由 M1-05 先用测试确认。不需要 D14a。

## D15 · `axiom.*` mutation 纳入 Orca 契约栅栏与幂等收据 — ACCEPTED（Henry 2026-10-17）

**背景**：契约栅栏（`orchestrationContractVersion`）与 `mutation_receipts` 幂等都由 `ORCHESTRATION_MUTATION_METHODS` 集合驱动，CLI 只给 `orchestration.` 前缀打版本戳。
**决定**：additive 扩展该集合与 CLI 打戳逻辑，把 `axiom.*` 的 mutation 方法纳入同一栅栏与收据机制，而不是另起一套。

## D16 · Worker CLI 命令挂在 `axiom attempt <verb>` 下 — ACCEPTED（Henry 2026-10-17；M0-11 保留的 CLI 名已按此）

**背景**：Orca CLI 已有顶层浏览器命令 `check`（`src/cli/specs/browser-basic.ts`），`axiom check` 会重名。
**决定**：Worker 面向的命令统一为 `axiom attempt submit | ask | blocked | handoff | inform | request | request-subtask | check`；术语表已同步。

## D17 · 产品代号定为 Axiom — ACCEPTED

**决定**：产品代号 **Axiom**（Henry 于 2026-09-26 确认）。桌面应用、`axiom` CLI、`axiom.*` RPC 前缀、`axiom/*` 分支前缀、`<userData>/axiom/` 数据目录、`src/main/axiom/` 代码目录均沿用；D1 中「待最终确认」的保留条件解除。

## D18 · Demo 与验证 fixture 采用双 fixture 制（G8） — ACCEPTED

**决定**（Henry 提供的原文，作为规范文本保留）：

> ## G8 — Demo and Validation Fixtures
>
> V1 uses two independent fixture classes.
>
> ### Controlled Acceptance Fixture
>
> The primary V1 demo and acceptance repository SHALL be a frozen, organization-controlled repository with:
>
> - an explicit redistribution license;
> - a pinned commit, Node version, and package-manager version;
> - deterministic offline build, typecheck, lint, unit, and integration tests;
> - a fast verification path of no more than 3 minutes;
> - a full regression path targeted at no more than 8 minutes;
> - 150–500 tracked files and at least 20 test files;
> - one Goal decomposable into 8–15 Tasks, with at least three Tasks independently ready for parallel execution;
> - predefined deterministic failure, merge-only failure, Agent crash, retry, and stale-completion scenarios.
>
> The fixture baseline SHALL remain unchanged during V1 except through an explicit fixture-version Decision. All scenarios and expected outcomes SHALL be stored as versioned fixture manifests.
>
> The provisional candidate is FlowTask at `b551cfaeb7ce2d42433b29d63c43659a6b9e4d56`, conditional on explicit license confirmation and a green reproducibility qualification under a pinned Node 22 and pnpm 10 toolchain.
>
> If the candidate does not satisfy every hard gate before the M0 exit, the project SHALL use an organization-owned reference task-management application instead.
>
> ### Blind External Validation Fixture
>
> A second, independently selected repository SHALL be chosen after the M4 implementation is substantially complete.
>
> It SHALL NOT be used to tune planning prompts, routing rules, Task templates, or verification policies before the blind validation run.
>
> Success on the controlled fixture proves deterministic end-to-end behavior. Success on the blind fixture provides evidence that the system generalizes beyond its prepared demonstration.

**要点**：
- **Controlled Acceptance Fixture**：冻结的、组织可控的仓库；硬门槛 = 明确的再分发许可、固定 commit / Node / 包管理器版本、确定性离线 build/typecheck/lint/unit/integration、快速验证路径 ≤ 3 分钟、全量回归 ≤ 8 分钟（目标）、150–500 个受跟踪文件且 ≥ 20 个测试文件、一个 Goal 可分解为 8–15 个 Task 且 ≥ 3 个可并行就绪、预置 deterministic failure / merge-only failure / Agent crash / retry / stale-completion 场景。基线在 V1 期间不变，除非有 fixture-version Decision；场景与预期结果存为版本化 fixture manifest。
- **候选**：FlowTask @ `b551cfaeb7ce2d42433b29d63c43659a6b9e4d56`，以「许可确认 + Node 22 / pnpm 10 下可复现资格测试通过」为条件；M0 出口前未过全部硬门槛则改用自有的参考任务管理应用。
- **Blind External Validation Fixture**：M4 基本完成后独立选定；盲测前不得用它调优规划 prompt、路由规则、Task 模板或验证策略。Controlled fixture 证明确定性端到端行为；blind fixture 提供泛化证据。

**后果**：M0 出口标准新增「Controlled Acceptance Fixture 资格测试」；章程 §9 与架构 §20/§21 据此改写；fixture manifest 成为 Evidence Deliverable；AGENTS.md 增加 fixture 使用规则。
**待明确**：盲测是否必须「通过」才算 V1 成功，还是「已执行并记录结果」即可（原文只说 success 提供泛化证据）。

## D19 · fork 基线冻结在上游 `3eb1adec2`（tag `axiom-base`） — ACCEPTED

**背景**：文档审计快照为 `646e9a5`（2026-09-25）；连接仓库时 fork `LaPaGaYo/Axiom` 的 main 已在 `408499ec5`（比快照多 137 个上游提交），上游 main 又前进到 `3eb1adec2`（2026-09-26，#23291）。fork 内尚无任何 Axiom 改动。
**决定**（Henry 2026-09-26）：先 fast-forward 到上游 main `3eb1adec2` 再冻结。已执行：`git merge --ff-only upstream/main`，本地 tag `axiom-base = 3eb1adec2`（push 到 origin 待在 Mac 上完成）。V1 期间不再同步上游，除非新的 Decision。
**复核**：`646e9a5..3eb1adec2` 共 148 个提交，触及 orchestration/RPC 的 11 个中只有 #22555（party 解析）改变了编排模型（见 D14 修订）；其余为 native-chat、session tab、终端 handoff 移除等外围改动。审计报告的关键结论（`worker_done` 直接 `completed` 并解锁下游、`project.*` 占用、消息类型 CHECK 枚举、artifact 强制 onorca.dev 域、coordinator 已退役、`nestedWorkerMaxDepth=1`、`SCHEMA_VERSION=42`、`docs/` 缺 ARCHITECTURE/CONSTITUTION/CHARTER、`@ts-nocheck` 基线 132 个 runtime 模块）在新基线上全部复核成立。
**修订（2026-10-22，D72）**：V1 前做一次全量基线重置（UPSTREAM-3，恢复开发后、M3-02 之前），完成后新基线 tag `axiom-base-2`；之后仍按 D56 只摘取。

## D20 · OpenAI 模型的接入方式：A-lite（Codex 在 Mac 上运行，由 Claude 经计算机使用启动） — ACCEPTED

**背景**：Claude 可用的两个 shell（Mac 上的本地 Linux 沙盒、云端沙盒）对 `api.openai.com` 与 `chatgpt.com` 的连接都被网络策略拦截（代理 403）；本地沙盒也看不到 Mac 上已登录的 `~/.codex`；仓库要求 Node 24 + pnpm 12 与 Electron 原生模块，沙盒只有 Node 22、无 pnpm，因此 `pnpm install / tc / test` 也只能在 Mac 上跑。
**决定**（Henry 2026-09-26）：Codex CLI 在 Henry 的 Mac 上运行；Claude 通过「计算机使用」在 Terminal 中启动 `codex exec`（以及 pnpm 安装/检查命令），Task 简报与运行日志放在仓库的 `.axiom-work/`（简报纳入版本控制，日志 gitignore）；Claude 通过连接的文件夹读取结果、审核 diff、发起验证命令。
**理由**：这是当前网络策略下唯一能让 Codex 真正在仓库里干活的方式；也是 Axiom 「简报 → Worker 执行 → 独立验证 → 集成」流程的手工演练。
**取代规则**：若网络设置放行 `api.openai.com` 且提供 OpenAI API key，可改为 Claude 直接驱动 Codex（原方案 A）。

## D21 · 产品机器身份（bundle id、scheme、可执行名、发布源） — ACCEPTED

**决定**（Henry 2026-09-26）：app id / bundle id `com.lapagayo.axiom`（computer-use 辅助进程 `com.lapagayo.axiom.computer-use`，mobile `com.lapagayo.axiom.mobile`）；productName `Axiom`；URL scheme `axiom://`；可执行名 `Axiom`（macOS/Windows）与 `axiom-ide`（Linux 包与二进制）；CLI `axiom`（dev 构建 `axiom-dev`）；发布源 GitHub `LaPaGaYo/Axiom`；Windows 暂不签名（不设 `publisherName`）。
**后果**：`src/shared/local-build-compatibility-contract.json` 的 appId 变更后旧 Orca 数据目录不再互认（全新产品，可接受）；macOS TCC 授权随 bundle id 重置；M0-02 按此实施，并使 vendor-egress 基线相应收缩。
**取代规则**：更改 bundle id 需新 Decision，并评估权限重置与数据目录迁移。

## D22 · M0-01 集成记录 — ACCEPTED（事实记录）

vendor-egress ratchet（Codex attempt `axiom/attempt/M0-01/1`，候选 `7115f1cb9`）经独立验证（`.axiom-work/verifications/M0-01-1.md`：ratchet、27 个单测、`tc:node`、changed-code 质量门、完整 `pnpm lint` 全部 PASS；注入/allow 标记验收在沙盒独立复现）后以 `--no-ff` 合入 main（`7579ec17c`）。基线：544 个文件 / 763 个 (file, needle) 对，M0 后续任务只能使其收缩。


## D23 · M0-02 集成记录 — ACCEPTED（事实记录）

产品机器身份（D21）由 Codex 经 5 次 Attempt 完成（`axiom/attempt/M0-02/1..5`，同一基线 `0720ac7fa` 上叠加；attempt 2/4 为验证后的 NEEDS_FIX 返工，attempt 3 为 MINOR_ADJUSTMENT 范围扩展），候选 `369765e4f` 经独立验证（`.axiom-work/verifications/M0-02-5.md`）后以 `--no-ff` 合入 main（`9ac363a7e`）。验证事实：ratchet PASS 且基线 763 → 687 对（−76）；`tc:node/cli/web`、changed-code 质量门、`verify:cli-bin`、skill manifest/guides、完整 `pnpm lint` 全部 PASS；macOS computer-use 辅助进程 Swift 包在 Mac 上编译通过；全量 vitest 16 个失败文件中 13 个在 main 上同样失败（宿主环境）、2 个为计时抖动（候选与 main 各 10/10 焦点复跑通过）、1 个为上游测试缺陷（`tests/e2e/.cross-version-checkouts/` 未被排除）。
**保留的风险/后续**：真实打包、通用二进制 helper 构建与签名未演练（M0 出口检查）；29 处用户可见文案仍写 `orca://pair`（CLI 帮助/错误文本、渲染层标签、6 个 i18n 文件）→ 归入 M0-05；`e2e-worker-env-isolation` 与 `pty-runtime-hidden-at-spawn-mark` 两个上游测试的稳定性问题各立 hygiene 跟进项。

## D24 · M0-03 集成记录 — ACCEPTED（事实记录）

产品出口策略由 Codex 经 2 次 Attempt 完成（`axiom/attempt/M0-03/1..2`；attempt 2 仅修复 `updater-test-harness.ts` 的 max-lines 违规），候选 `07f1d3aac` 经独立验证（`.axiom-work/verifications/M0-03-2.md`）后以 `--no-ff` 合入 main（`aefbf5b5b`）。实现：新增 `src/shared/product-egress-policy.ts`（纯常量，main/renderer/CLI 共用，配套测试钉死 V1 取值）；updater feed 改为 GitHub `LaPaGaYo/Axiom`（四个发布通道常量同指一个仓库），**自动/后台/唤醒检查关闭**，菜单手动检查保留；changelog、nudge、plugin kill-list、feedback/crash 上传、官方构建 diagnostics 上传全部为 `null` → 不发起任何请求（测试断言 mocked `net.fetch` 未被调用）；`ORCA_DIAGNOSTICS_TOKEN_URL` 编译期常量与 CI 注入删除。验证事实：ratchet PASS 且基线 687 → 652 对；焦点测试、`tc` ×3、changed-code 质量门、完整 `pnpm lint` PASS；全量 vitest 16 个失败文件 = 13 个已知环境性 + 2 个已知上游问题 + `ssh-remote-commands` 一次负载超时（焦点复跑 3/3 通过）。
**保留的风险/后续**：dev 通道共用一个仓库后 GitHub Atom feed 条目有限，若将来发布高频 dev tag 可能挤掉 stable/RC 条目（V1 不发布 dev 通道；通道枚举收敛另立任务）；真实打包与运行时代理抓包未演练（M0-08 / M0 出口）；crash 对话框与 diagnostics 设置的文案仍提及上传（M0-05）。

## D25 · V1 无产品遥测：移除 PostHog 传输与依赖，`track()` 保留为本地校验空操作 — ACCEPTED（Henry 2026-10-02）

**提议**：Axiom V1 不采集产品遥测。删除 `posthog-node` 依赖、PostHog 传输、`ORCA_POSTHOG_WRITE_KEY` 编译期常量、CI secret 注入与打包后常量校验脚本；`src/main/telemetry/client.ts` 的 `track()` 继续做事件 schema 校验与 burst-cap（保住 27+ 调用点与事件词表/validator 测试），然后丢弃；首启遥测同意横幅与"分享匿名使用数据"开关从 UI 移除，`settings.telemetry` 持久化字段保留（向后兼容，未来可接自有 sink）。本地 diagnostics（bundle 收集、crash minidump、Privacy 面板的 diagnostics 区）不是遥测，原样保留。
**备选**：(a) 仅置 `TELEMETRY_ENABLED=false` 并保留依赖——打包产物仍含 PostHog SDK，与 orca-mapping §7 验证策略（`package.json` 无 `posthog-node`）冲突；(b) 保留同意 UI 但无后端——开关无实际作用，误导用户。
**后果**：事件词表成为"预留接口"而非实时数据源；未来若要启用自有遥测需新 Decision 与新的 sink 实现 + 同意 UI。M0-04 按此实施。
**取代规则**：启用任何遥测传输需新 Decision，并重新引入同意 UI。

## D26 · M0-04 集成记录 — ACCEPTED（事实记录）

去遥测（D25）由 Codex 经 4 次 Attempt 完成（`axiom/attempt/M0-04/1..4`：1 = 实现；2 = 修 `no-useless-return` 并按授权撤掉同意 IPC 全链路；3 = 重生成运行时 catalog 后发现生成器会把孤儿字符串（含 `posthog` 关键字）搬进启动 bundle、被 ratchet 拦下，Worker 正确停下报告范围冲突；4 = 按上游做法 `ea102a9eb8` 用脚本从六个 locale 文件精确删除 34 个孤儿 key，运行时 catalog 与 main 字节一致），候选 `d02fab2ea` 经独立验证（`.axiom-work/verifications/M0-04-4.md`）后以 `--no-ff` 合入 main（`cf07b00a2`）。实现：`posthog-node` 从 `package.json`/lockfile/打包模块表移除；`src/main/telemetry/client.ts` 的 `track()` = 校验 → burst-cap → 丢弃；`ORCA_POSTHOG_WRITE_KEY` 常量、CI secret 注入与打包后校验脚本删除；首启同意横幅与 Privacy 面板的用量开关移除，同意 IPC 撤掉，`settings.telemetry` 数据模型保留。验证事实：ratchet 652 → 636；焦点测试、`tc` ×3、changed-code 质量门、`pnpm install --frozen-lockfile --offline`、完整 `pnpm lint` PASS；全量 vitest 失败集 = 已知 15 个（13 环境性 + 2 上游问题），无新失败。
**保留的风险/后续**：少量用户可见文案仍提及 telemetry/用量数据（M0-05）；打包启动的零遥测由 M0-08 出口抓包确认。

## D27 · M0-06a 集成记录 — ACCEPTED（事实记录）

cloud 服务置于产品出口策略之后，由 Codex 经 2 次 Attempt 完成（`axiom/attempt/M0-06a/1..2`；attempt 1 把"分享 host 列表为空即拒绝"放在 `axiom:` 分支之前导致产品自身深链被拒，并在沙盒跑 `pnpm install --offline --ignore-scripts` 弄坏宿主 Electron 二进制；attempt 2 按 addendum 修复解析顺序并补 pin 测试），候选 `75b3e74c3` 经独立验证（`.axiom-work/verifications/M0-06a-2.md`）后以 `--no-ff` 合入 main（`3b85ebcd6`）。因分支基线早于 M0-04 集成，合入后在合并树上执行回归（`.axiom-work/verify-merged.sh M0-04 M0-06a`，日志 `verify-merged-3b85ebcd6-*.log`）：基线重生成结果与自动合并一致（620 对），ratchet、两任务焦点测试、`tc` ×3、changed-code 质量门、全部额外断言、完整 `pnpm lint` 均 PASS。实现：`ProductEgressPolicy` 新增 `cloudAuth`/`pushGatewayOrigin`/`artifactShareApiOrigin`（均 `null`）与 `skillShareHosts`（空）；打包构建不再回退到任何厂商默认值，Orca Cloud 登录/relay、push、artifact 分享、skill cloud 在未设环境变量时为 `unconfigured`（不发请求），CLI `artifacts` 返回类型化的未配置错误；skill 分享链接仅接受裸 id 与 `axiom://skills/share/<id>`。
**保留的风险/后续**：UI 中仍有登录/分享邀请文案与入口（M0-05a/05b）；环境变量重新启用 artifact/skill API 时仅允许 policy host 或非打包 loopback，未来接入自有 host 需新 Decision；打包与代理抓包验证归 M0-08。流水线新规：Worker 不得在沙盒执行任何写 `node_modules` 的命令；`attempt.sh` 检测到篡改会先 `pnpm install --frozen-lockfile` 修复再验证；`verify-merged.sh` 成为合并树回归的标准工具。

## D28 · 采用 Ponytail"懒惰资深开发"规则（所有贡献者与 Worker） — ACCEPTED（Henry 2026-10-02）

**决定**：把 https://github.com/DietrichGebert/ponytail （MIT）的规则作为 `AGENTS.md` 的"Lazy Senior Dev Mode (Ponytail)"一节，对 Claude 与 Codex Worker 同时生效（Codex 自动读取仓库根 `AGENTS.md`，无需改 brief）：写代码前按阶梯停在第一个成立的台阶——YAGNI → 仓库已有实现 → 标准库 → 平台原生 → 已装依赖 → 一行 → 最后才写最小代码；bug 修根因不修症状；不加未被要求的抽象、依赖和脚手架；最短可用 diff。
**边界**：本节只收窄"怎么写"，不削弱架构不变量、边界处 schema 校验、`SAFETY:` 断言规则、`max-lines` 与模块命名规则、验证证据与 Decision 记录；"一个可运行检查"在本仓库等于一个聚焦的 vitest 测试；带上限的刻意简化要加 `ponytail:` 注释，属于架构层面的还要记 Decision 或后续 Task。Claude 侧同一规则以账号技能 `ponytail` 安装（原文 + Axiom 约束附注）。
**动机**（Henry）：避免把小任务做成大工程、反复造轮子。
**取代规则**：移除或放宽本节需新 Decision。

## D29 · 开发流水线引入 Jev 作为纯建议性分诊（M5 校准数据起点） — ACCEPTED（Henry 2026-10-03）

**决定**：在 A-lite 流水线的每次 Attempt 验证之后，调用 TypeSafe System One（`jev-latest`，HTTP API，Node 内置 `fetch`，无新依赖）对固定的类型化问题给出判断：每个失败测试"是否可能由候选 diff 引起"（Noul）、Worker 报告相对提交合同的完整性（Score 0–3）、是否越界（Noul）、每条建议 follow-up 的 replan 分级（Choice：NO_REPLAN / MINOR_ADJUSTMENT / MAJOR_REPLAN / NOT_A_WORK_ITEM）。结果写入 `.axiom-work/logs/jev-<ID>-<seq>-<ts>.json`，附 `human_verdict` 槽位由验证者填写人工裁定。
**边界**：纯建议，任何门禁、判定或合入都不依赖它（章程 Decision Engine Boundary；与产品代码无关，不经 `DecisionEngine` 抽象，因为它不在产品内）；API key 只存放于 Mac 的 `~/.config/axiom/typesafe.env`（mode 600，仓库之外，Codex 沙盒不可见），脚本不打印、不提交；无 key 时静默跳过；仅在 Mac 上运行（Codex 沙盒与 Claude 容器无该域名出口）。盲测 fixture（G8）不参与。
**动机**：Henry 希望借 Jev 更好地判断进度与方向；评估结论是它适合窄判断而非方向判断，故限定为分诊 + 提前积累 (状态, 问题, 答案, 人工裁定) 校准集供 M5 使用。首次运行（M0-06b attempt 2）：报告完整性 2.99/3、越界概率 0.20（将 addendum 授权纳入状态后从 0.48 降至 0.20）、三条 follow-up 均判 NO_REPLAN，与验证者判断一致。
**取代规则**：让 Jev 的输出影响任何门禁或自动决定需新 Decision，且必须经产品侧 `DecisionEngine` 抽象。

## D30 · M0-06b 集成记录 — ACCEPTED（事实记录）

marketplace 官方源禁用 / skills 安装源改 `LaPaGaYo/Axiom` / star 提示禁用，由 Codex 经 2 次 Attempt 完成（`axiom/attempt/M0-06b/1..2`：attempt 1 确定性门全过，但全量 suite 抓到 `src/shared/plugins/plugin-marketplace.ts` 在模块加载时 import `resources/**` 的真实回归；attempt 2 改为由 `plugin-bundled-bootstrap.ts` 运行时读取的索引作为"bundled 身份即在索引中"的信任依据、以参数传入 install 链路，publisher 不再授予信任），候选 `686034b92` 经独立验证（`.axiom-work/verifications/M0-06b-2.md`，含全量 suite：回归消失，失败集 = 已知 15 + 2 个负载性抖动）后以 `--no-ff` 合入 main（`7043764a3`），合并树回归（`verify-merged.sh M0-06b`）PASS，基线 620 → 594 对。
**保留的风险/后续**：`resources/plugins/**` 内置插件仍沿用上游 publisher 身份（仅资源标识）；用户自行添加的 marketplace 源按请求刷新；Landing/support 等 GitHub 链接文案归 M0-05a。卫生项：`.github/workflows/pr.yml` 自 M0-01 起缺少 `check-vendor-egress-ratchet` 步骤（`pr-workflow-lint-parity` 一直失败的真实原因）→ 新开 M0-HYG 任务与上游测试稳定性问题一并处理。

## D31 · M0-05a 集成记录 — ACCEPTED（事实记录）

产品链接 / README / 署名 / `orca://` 文案由 Codex 经 2 次 Attempt 完成（`axiom/attempt/M0-05a/1..2`；attempt 2 仅把 `MobilePage.test.tsx` 超出 800 行的用例拆到 `MobilePage.install-links.test.tsx`），候选 `0062a1873` 经独立验证（`.axiom-work/verifications/M0-05a-2.md`，含全量 suite：失败集 = 已知集合，无新失败）后以 `--no-ff` 合入 main（`50b4301b1`），基线 594 → 559 对。实现：policy 新增 `repositoryUrl`/`issuesUrl`（由 `updateFeed` 推导）、`docsUrl`（仓库 README）、`communityLinks`（空）；渲染层/CLI 的上游仓库链接、文档站链接、Discord/X 链接、`https://app.orca.dev/skills/share/…` 形式、移动端 APK 下载链接全部改为读 policy 或不渲染；29 处 `orca://pair` 文案改为 `axiom://pair`（六个 locale 只替换子串，key 不变）；`README.md` 重写为 Axiom（使命、状态、Based on Orca 署名、Developing、Documentation、License）；新增 `NOTICE.md`（MIT，Lovecast Inc. 版权与修改声明）；`LICENSE` 未动。
**保留的风险/后续**：UI 字符串与 i18n 值里的产品名 "Orca"、`docs/site/**`、内置 skill 指南文案归 M0-05b（会改变 i18n key hash，需要 Henry 决定翻译回退与 `docs/site/` 去留）；移动端面板本身由 M0-07 移出构建。

## D32 · 品牌文案与文档站：UI 字符串 "Orca"→"Axiom"，翻译允许回退英文，上游文档站保留并改造 — ACCEPTED（Henry 2026-10-03）

**决定**（Henry）：应用与 CLI 中用户可见的产品名全部改为 Axiom；其他五种语言若因此丢失翻译，回退英文可以接受；`docs/site/`（上游文档站）保留，改造为 Axiom 的文档而不是删除。
**实施方式**（验证者核实后的最小方案）：本仓库的 i18n key 是稳定标识（`auto.<file>.<sha1>` 只在 `localize-renderer-strings.mjs` 为**新**字符串生成时计算；既有 `translate(key, default)` 调用的 key 不随 default 变化），`verify-localization-extraction` 对 "en.json 值 ≠ 调用点默认值" 只报告不失败。因此 M0-05b-1 同时改调用点默认文本与六个 catalog 的**值**、key 不动：翻译得以保留（品牌词在各语言里都是拉丁拼写，直接替换），运行时必需 catalog 不膨胀；Henry 接受的"回退英文"成为兜底而非必然。不改的东西：标识符、`ORCA_*` 环境变量（D13）、skill 名（`orca-cli` 等）、`orcad`、测试 fixture、署名文本。M0-05b-2：`docs/site` 改名改链接，删除 `mobile`/`android-apk`/`telemetry` 三页，安装页改为"预发布：从源码构建"，首页注明文档继承自 Orca 正在修订；内置 skill 指南的产品名同样处理并重生成 manifest。
**取代规则**：若将来需要改 skill 名、守护进程名或环境变量名，需新 Decision 并评估兼容性（D13）。

## D33 · 上游 cloud 基础设施树删除；mobile 树保留但声明为不交付 — ACCEPTED（Henry 2026-10-03）

**提议**：删除 `cloud/`（529 个文件：relay/push/login 的部署与运维基础设施）及其 CI（`.github/workflows/cloud-*.yml`、`.github/actions/cloud-sql-rollout-lease/`、CODEOWNERS 对应行）——`src/`、`config/`、`tests/` 均不依赖它，git 历史保留。`mobile/`（3394 个文件）保留在树中：桌面构建与若干根级门禁（`build-mobile-web-app-bundle.mjs`、oxlint/knip/reliability-gates 配置、changed-code 质量门）引用它，删除成本高于收益；但移除其发布/CI 工作流（`mobile.yml`、`mobile-android-release.yml`、`mobile-ios-release.yml`、`install-mobile-dependencies` action，PR 工作流中的 mobile 依赖安装与 mobile web app 作业），并在 vendor-egress ratchet 中把 `mobile/**` 声明为不交付代码予以排除。桌面端的移动配对面板不在本决定范围内。
**备选**：按 orca-mapping §7 原表述"保留目录但移出默认构建"同时保留 cloud/——cloud 与桌面产品零耦合，保留只剩噪音与误导；或连 mobile/ 一起删——需要改动 6+ 个根级配置与脚本，且桌面端配对功能的去留是产品决定，留待 V1 之后。
**后果**：ratchet 基线减少约 205 对（cloud ~126 + mobile ~79）；上游针对 onorca 基础设施的工作流不再存在于本仓库。
**取代规则**：恢复 cloud/ 或删除 mobile/ 需新 Decision。

**修订（2026-10-24，Henry："同意整节隐藏,并且窗口标题改成Axiom"）**：V1 没有云账号，设置 › Axiom Account 整节隐藏（导航、搜索与面板；`src/shared/cloud-account-availability.ts` 的 `CLOUD_ACCOUNT_AVAILABLE` 由 `PRODUCT_EGRESS_POLICY.cloudAuth` 为 null 推出，构建带云默认值时自动恢复），账号代码保留；同时按 D32 把原生窗口标题改为 Axiom / Axiom Web（M0 漏改）。实施：UI-HYG。

## D33a · 修正 D33：`mobile/` 仍是交付代码（桌面包内含 mobile web bundle），保留在 ratchet 与 CI 中；只删原生发布工作流 — ACCEPTED（Henry 2026-10-04）

**背景**：M0-07 attempt 1 的 Worker 正确地停下并提交了部分结果（`.axiom-work/reports/M0-07-1.md`）：(a) brief 里"`src/`、`config/`、`tests/` 不依赖 `cloud/`"不成立——`src/main/runtime/push/push-host-proof-vector.test.ts` 从 `cloud/packages/push-contract` 引入 fixture，`tests/e2e/relay-region-{correction,compatibility}.unit.test.ts` 测的是 cloud relay 代码，`config/reliability-gates.jsonc` 有四条门禁引用 cloud 路径，`config/scripts/source-tree-walk-benchmark.mjs` 扫描 `cloud/apps`；(b) D33 把 `mobile/` 当作不交付代码排除出 ratchet 的前提是错的——`config/electron-builder.config.cjs` 在打包时把 `mobile/` 构建出的 **mobile web bundle**（`out/mobile-web`，桌面端配对手机时提供的网页版 companion）装进桌面应用，所以 `mobile/` 的代码随桌面产品交付，其中的厂商出口 needle 必须继续受 ratchet 约束；打包工作流里的 `install-mobile-dependencies` 步骤也因此不能删。
**决定**：
- `cloud/` 照删，先处理依赖：push-contract 的 proof-vector fixture 移入 `src/main/runtime/push/__fixtures__/`；删除两个 cloud relay 的 e2e 测试；reliability gates 中以 cloud 文件为测试对象的两条（`relay.control-activation-ownership`、`relay.assignment-headroom-scope`）移除，另两条（`mobile-relay.endpoint-recovery`、`desktop-relay.assignment-backpressure`）只去掉 cloud 源码链接；benchmark 去掉 `cloud/apps`；lint/scope 配置里的 cloud 忽略模式与注释留作后续清理。
- `mobile/` **不**从 ratchet 排除（撤回 attempt 1 的排除；基线只减 cloud 的 pair）；保留 `mobile.yml` 检查、`install-mobile-dependencies` 及其所有使用、`pr.yml` 的 `mobile_web_app` 作业；只删 `mobile-android-release.yml` 与 `mobile-ios-release.yml`（原生 App 不构建不发布）。
- 是否把"手机 companion"整体从桌面端移除（连同 web bundle、配对 UI、relay/push 客户端）是另一个产品决定，不在 M0 内。
**取代规则**：取代 D33 中关于 mobile ratchet 排除与 mobile CI 的部分；cloud/ 删除部分不变。
- **修订（2026-10-22，D75，Henry 同意）**：V1 起桌面打包不再内嵌 mobile web bundle，`mobile/` 不再算交付代码；棘轮把 `mobile/**` 作为不交付代码排除，上游 mobile 测试不阻塞合入。原生发布工作流仍是删除状态。手机端在 V1 之后必做（DEF-26）。（2026-10-23 D75 修订：不打包与棘轮排除推迟，`mobile/` 暂仍随包交付、留在棘轮里，D33a 在这两点上继续有效。）

## D34 · M0-05b-2 集成记录 — ACCEPTED（事实记录）

文档站与内置 skill 文案由 Codex 经 2 次 Attempt 完成（attempt 1 `fa480d1e6`：54 页文档站 + `skill-guides/**` 改完、三页删除、`@axiom/docs`，但 `skills/*/SKILL.md` 是从 `skill-stubs/` 生成的——brief 漏列了源目录，Worker 正确地拒绝手改生成物并报告；attempt 2 `f141c24ca`：改 9 个 stub 源文件（30 处产品名 + 3 处命令名）后用仓库命令重生成，生成器按原文剥掉的 Linux 读屏段落保持逐字不变），经独立验证（`.axiom-work/verifications/M0-05b-2-2.md`：ratchet、焦点测试、`tc` ×3、changed-code 质量门、九条 `git grep` 断言、`node --test` 文档站 13 项、`verify:bundled-skill-guides`、manifest 校验、完整 `pnpm lint` 全部 PASS）后合入 main（`fde906de9`，plumbing 合并以免占用正在跑队列的工作树）。基线 559 对不变：`docs/**` 与 skill 路径不在 ratchet 扫描根内，brief 的"必须缩小"写错。
**保留的风险/后续**：文档页仍有描述上游行为之处（首页已注明"继承自 Orca、修订中"）；`skill-stubs/_shared/cli-resolution.md` 的 Linux 读屏段落与 `generate-bundled-skill-guides.mjs` 里剥它的正则应一起删除（MINOR_ADJUSTMENT，`config/scripts` 小任务）；`docs/site/public/docs/**` 媒体文件名仍含 `orca`（资源名，非文案）。合并树全量回归见 D36。

## D35 · M0-05b-1 集成记录 — ACCEPTED（事实记录）

应用与 CLI 的产品名（D32）由 Codex 经 4 次 Attempt 完成（1 = 改名本身，948 个文件，仅 `max-lines` 一处不过；2 = 两条提示语缩短，完整 lint 过，但**全量** suite 抓到 49 个 `src/main`/`src/shared`/`config/scripts` 测试文件断言旧文案——brief 的焦点测试目标没盖到这些目录；3 = 更新 48 个测试文件的 59 处期望值、重生成 6 个 shell wrapper 快照、两处 `as Error` 改为无断言匹配器，全量 suite 只剩 14 个已知环境性文件 + `macos-tcc-prompt-localization`，Worker 正确地拒绝把该测试改弱；4 = 授权后改 `config/scripts/locale-macos-tcc-key-overrides.mjs` 的 12 条翻译值（catalog 修复策略的源头，不改会被回写成 Orca）），候选 `a90f4070d` 经独立验证（`.axiom-work/verifications/M0-05b-1-4.md`：全量 suite 14 失败 = 已知环境性集合、ratchet、`tc` ×3、changed-code 质量门、三条非空转 extra、完整 `pnpm lint` PASS）后合入 main（`f16d28587`，plumbing 合并）。实现：渲染层 876 段、CLI 742、main 454、shared 140、六个 catalog 值（en 782 / es 608 / fr 779 / ja 771 / ko 778 / zh 789）、运行时 catalog 77；**key 全部不动**（六个 catalog 叶子数不变，翻译全部保留，`en.json` 里剩下的 9 个 "Orca" 都是 key）；extraction drift 52 = main；基线 559 不变。
**保留的风险/后续**：`# Orca-generated …` shell 标记串与 `orca.yaml`/`Orca.app` 路径字面量有意保留（兼容旧版本写出的文件）；流水线教训已记入 `claude/workflow-a-lite-v1.md`（仓库范围文本改动的 sidecar 目标必须是全 suite；`! rg …` 断言在这台 Mac 上空转，已改 `git grep` 并让 `verify.sh` 对缺命令判失败）。合并树全量回归见 D36。

## D36 · M0-07 集成记录与 M0-05b-2 / M0-05b-1 / M0-07 合并树回归 — ACCEPTED（事实记录）

cloud/ 与原生 mobile 发布 CI 的移除（D33 经 D33a 修正）由 Codex 经 4 次 Attempt 完成（1 = Worker 因 brief 前提不成立而停下并提交部分结果，促成 D33a；2 = 配置改动就绪但 `git rm`/`git mv` 被沙盒拒绝——沙盒保护 `.git/`；3 = 改用 `rm`/`mv`：570 个文件删除 + push-contract 的 proof-vector fixture 搬入 `src/main/runtime/push/__fixtures__/`，并发现五处引用已删文件的残留；4 = 按授权清掉残留：第五条 reliability gate、三个 workflow 形状测试、`unit-tests.yml` 的 `relay_integration` 作业、`mobile.yml` 的过期触发路径），候选 `ae1505f13` 经独立验证（`.axiom-work/verifications/M0-07-4.md`）后以 `--no-ff` 合入 main（`a15d380e7`；两处冲突按既定规则解决：sidecar 取分支版本、决策日志取 main 版本）。实现：`cloud/`（528 文件）、26 个 `cloud-*` 工作流、`cloud-sql-rollout-lease` action、`mobile-{android,ios}-release.yml`、两个 cloud relay e2e 测试及其 helper 删除；reliability gates 135 → 132；`mobile/` **保留在 ratchet 与 CI 中**（撤回 attempt 1 的排除），基线 559 → 434（恰为 cloud 的 pair 数）。
**合并树回归**（`verify-main.command` 两次，main `a15d380e7` 与 `919500130`）：第一次抓到 4 个 `config/scripts/*-skill-guidance.test.mjs` 断言 M0-05b-2 改名前的指南文案 → M0-05b-2 attempt 3 更新这四个测试并合入（`919500130`）；第二次（2026-10-10，`verify-merged-919500130-20261010-114223.log`）：基线重生成无变化（434）、ratchet、`tc` ×3、changed-code 质量门、三个任务的全部 10 条 sidecar 断言、完整 `pnpm lint` PASS；全量 vitest 13 个失败文件 = `known-environmental.txt` 全集（`relay-region-correction` 已随 cloud 删除，从名单移除），无新失败。M0-05b-2、M0-05b-1、M0-07 三者的集成证据至此完整。
**保留的风险/后续**：托管 CI 尚未在新的工作流形状上跑过（本地 `pr-workflow-lint-parity` 与形状测试通过）；lint/scope 配置里的 cloud 忽略模式、`check-root-directory-entries` 的合成 fixture、四处引用 cloud 路径的注释、`ci-shard-timings.json` 里已删测试的计时条目留待一次 hygiene 任务；是否整体移除桌面端的手机 companion 另行决定（D33a）。

## D37 · 冷启动零出口：用户配置 provider / 集成或主动触发之前，应用不发起任何网络请求 — ACCEPTED（Henry 2026-10-10）

**背景**：M0-08 的运行时抓包（记录型本地代理；Chromium 走 `--proxy-server`，Node/undici 与子进程走 `HTTPS_PROXY` + `NODE_USE_ENV_PROXY=1`）在全新 profile 冷启动 + 空转 20 s 内记录到 `chatgpt.com` ×2 与 `github.com` ×2，两种场景（停在 onboarding / 进入主窗口）完全一致、可复现（`.axiom-work/logs/verify-M0-08-{1,2}-*.log`，证据 `docs/review-evidence/axiom-m0/M0-08-egress-capture.md`）。源码归因（Worker 报告 `.axiom-work/reports/M0-08-2.md`）：(1) 用量/限额服务启动 1 s 后的延迟刷新调用 Codex 的 usage / reset-credit 接口（`src/main/rate-limits/codex-backend-usage-client.ts`、`codex-reset-credit-client.ts`），并可能先执行一次 Codex CLI 的配额探测（子进程继承代理环境，故被记录）；(2) onboarding / Landing 挂载时的 preflight 无条件执行 `gh auth status`（`src/main/preflight/agent-detection.ts:256,383`），`gh` 访问 github.com。两者都不是上游厂商遥测，而是用户未配置、未操作时的自动外联。
**决定**：V1 原则——冷启动与空闲不外联。preflight 只做本地检测（二进制存在、版本）；认证探测（`gh auth status`、Codex 配额/用量）只在用户显式"连接/检查"或已配置对应 provider / 集成后运行；用量轮询只在至少一个账号已配置时启动。`tests/e2e/golden-egress-cold-start.spec.ts` 成为 M0 出口门禁（必须绿）。
**备选**：(a) 把 `chatgpt.com`、`github.com` 加入 e2e 允许名单——掩盖问题；(b) 保持现状、e2e 降级为报告——失去门禁价值。
**后果**：onboarding 中 GitHub / Codex 的状态在用户点"连接"前显示"未检查"；M0-09 实施，叠在 M0-08 分支上，两者一起合入以保持 main 没有红检查。
**取代规则**：允许任何启动期自动外联需新 Decision 并进入出口策略。

**归因更正（2026-10-10，M0-09 attempt 2 的宿主抓包，`.axiom-work/logs/verify-M0-09-2-20261010-154117.log`）**：带进程归因的记录代理把两个域名都定位到**启动期由 Axiom 自己拉起的两个 `codex` 进程**——`chatgpt.com` ×2 来自这两个 `codex` 进程本身，`github.com` ×2 来自它们各自派生的 `git remote-https https://github.com/openai/plugins.git`（Codex CLI 启动 app-server 时同步插件市场）。拉起点是 `src/main/startup/main-process-ready-runtime.ts` 的启动期 managed-hook 对账：`ensureRealHomeCodexHookState` 与 `installManagedAgentHooks → codexHookService.install()` 各跑一次 `codex app-server` trust-grant 会话（dev 启动日志恰有两行 `[codex-trust-grant] granted … via codex app-server`），只要 PATH 上有 `codex` 就在全新 profile 上无条件执行。背景里点名的两条路径这次没有出流量——用量轮询只在窗口可见且聚焦时运行（后台 e2e 从不聚焦），`gh` 在这台机器上没有产生流量——但代码上都是无条件的，仍按本决定关闭并以单元测试覆盖。决定本身不变。

**修订（2026-10-26，harness 更新检查；Henry 2026-10-26："你这个我同意"）**：harness 的"检查更新"是用户主动触发的出站（本条的"主动触发"）：只在用户点击时发生，走包管理器自己的查询（Homebrew → `formulae.brew.sh`，npm → `registry.npmjs.org`），登进产品出站策略表并在 UI 上写明去向；不定时、不自动，定时提醒以后作为默认关的开关加入。Codex 自己的启动更新检查在 Axiom 布置的账号目录里关闭（D57 修订行、M3-08d）。落点 M3-10（doctor 的命令行输出）与 V1.5 的设置页按钮。

## D38 · M0-08 + M0-09 集成记录：冷启动零出口门禁与 provider activation — ACCEPTED（事实记录）

运行时出口抓包（M0-08，2 次 Attempt：1 = 实现，`tc:cli` TS6307 / 猜测的 UI 等待 / 证据文件被 `docs/**` 忽略；2 = 修复，候选 `1441dee69`，作为测试与证据改动 VERIFIED 但因 e2e 为真红而留在分支上）与冷启动零出口（M0-09，5 次 Attempt：1 = lsof 归因，`github.com` = `git-remote-http`、`chatgpt.com` 未归因；2 = 300 ms 保持 + `netstat -anv` + `ps` 血缘 + 分栈选择，两个域名都定位到启动期的两个 `codex` 进程及其派生的 `git remote-https https://github.com/openai/plugins.git`；3 = 产品改动——每个 profile 的 **provider activation** 记录与各处门禁，e2e 转绿，但 `tc:cli` 未跑、两份规范文档被 oxfmt 重排、非 Codex provider 永不激活；4 = 三项收尾（`tsconfig.cli.json` 登记新模块、还原两份文档的格式、PTY 启动统一入口按 `launchAgent` 记录激活）；候选分支全量 suite 抓到焦点目标盖不到的一个真失败——`global-fetch-call-site-audit` 把名为 `fetch` 的回调参数当成裸 fetch 调用点；5 = 仅改参数名），最终候选 `b1fba5f8e` 经独立验证（`.axiom-work/verifications/M0-09-5.md`；全量 suite 在 attempt 4 候选上跑，与最终候选只差该改名，改名后审计测试与全部 rate-limits suite 在 attempt 5 上复跑通过）后一次合入 main（`--no-ff` 合并 `3a88dae3b`；唯一冲突是两边都新增的流水线 brief/sidecar，取分支版本），再在 main 上跑 M0-08 + M0-09 sidecar 并集（含两次冷启动 e2e）与完整 lint（`verify-merged-3a88dae3b-20261010-190012.log`：ratchet 434、`tc` ×3、changed-code 质量门、11 条额外断言（两次冷启动 e2e 共 8 个 tally 全为 `{}`）、完整 lint 全部 PASS；焦点单测 2 个失败文件均为已知环境性——`startup-shell-portability.live-shell` 与计时敏感的 `pty-runtime-hidden-at-spawn-mark`，后者在 8 分钟前同一代码的 attempt 5 焦点验证中通过）。基线 434 对不变。

**实现要点**：`GlobalSettings.providerActivations`（可选、默认 `{}`、zod 校验、渲染层不可写）记录用户在**本 profile** 中对某 provider 的首次动作（识别到的 agent 启动、Settings 装 hook、Integrations "Connect / Re-check"、添加 Codex 账号）；启动期 managed-hook 对账只为已激活的 Codex 跑 app-server trust-grant；非强制 preflight 只做本地检测并以 additive 的 `checked: false` 报告"未检查"（UI 显示"未检查 / Not checked"并保留 Connect / Re-check）；用量服务在没有已激活 provider 时不调度任何刷新，之后只抓已激活的 provider，手动刷新不受影响。`golden-egress-cold-start` 在宿主上两种场景均为 `{}`，成为 M0 出口门禁。

**保留的风险/后续**：老 profile 需要一次用户动作才会重新开始启动期 hook 刷新（启动路径按需 grant，能力不丢）；`opencode`/`minimax` 没有对应启动 id，只能经手动刷新或其它记录路径；后台 e2e 观察不到前台用量轮询与 `gh auth status`，这两处门禁靠单元测试（前台抓包列入 M0 出口检查）；`typecheck:e2e` 在 main 上仍为既有红（hygiene）。流水线教训：sidecar 断言先在候选上试跑；Worker 不得对 Markdown 跑格式化；`config/tsconfig.cli.json` 显式枚举 main 模块，CLI 可达图里新增模块必须登记。

## D39 · Controlled Acceptance Fixture 改为自建：`LaPaGaYo/flowtask-fixture`（MIT），Orca 式合成仓库继续用于 CI 级测试 — ACCEPTED（Henry 2026-10-15）

**背景**：D18/G8 写的暂定候选 "FlowTask @ `b551cfaeb7ce2d42433b29d63c43659a6b9e4d56`" 没有对应的仓库——项目文档、仓库、记忆里都没有 URL，Henry 本人也没有这个仓库；按 D18 的后备条款（候选在 M0 出口前过不了全部硬门槛即改用组织自有的参考任务管理应用）应改为自建。现成候选经核查也不满足硬门槛：小型 CLI（`taskbook`、`taskmd`、`locus` 一类）只有几十个文件、几乎没有测试套件；大型应用（Planka、Focalboard、super-productivity、Vikunja）文件数以千计、依赖数据库或外部服务、全量测试远超 8 分钟；而 fixture 必须由我们控制才能预埋五个场景、冻结 commit、写 manifest。上游 Orca 从未有过验收 fixture：它的 e2e 用 `tests/e2e/helpers/seeded-test-repo.ts` 在临时目录生成一个几乎空的 git 仓库，配合 `tests/e2e/fixtures/golden-stub-agent/` 的假 agent 脚本测 UI 与运行时。
**决定**（Henry 2026-10-15，仓库已建）：Controlled Acceptance Fixture 为自建的 **FlowTask** 参考任务管理应用，仓库 `https://github.com/LaPaGaYo/flowtask-fixture`，许可 MIT。形态：TypeScript（strict、ESM）；领域 = 项目 / 任务 / 标签 / 依赖 / 重复规则 / 活动日志 / 视图与报表；`flowtask` CLI；`node:http` 的本地 JSON API；JSON 文件存储（原子写入；不用原生依赖，保证离线确定性）；vitest 单测 + 以子进程方式驱动 CLI 与 API 的集成测试；`tsc` 构建；oxlint；注入式时钟与随机源，测试中不碰真实时间与网络。工具链固定：Node 22（`.nvmrc`）、pnpm 10（`packageManager` 精确版本）、锁文件提交。硬门槛按 D18：150–500 个受跟踪文件、≥ 20 个测试文件、`verify:fast`（typecheck + lint + 单测）≤ 3 分钟、`verify:full`（+ build + 集成）目标 ≤ 8 分钟、一个可拆成 8–15 个 Task（≥ 3 个可并行就绪）的 Goal、五个预置场景（deterministic failure / merge-only failure / Agent crash / retry / stale-completion）以版本化 manifest 固定。分两步交付：FT-01 应用本体与检查命令；FT-02 场景、manifest v1、Goal 分解参考与宿主时限资格测试；通过后冻结 commit 为 fixture v1（之后只经 fixture-version Decision 变更）。
**分工**：Orca 式的合成仓库 + 假 agent 继续作为 Axiom 控制平面 M1–M4 单测 / e2e 的手段（秒级、CI 每次跑）；FlowTask fixture 只用于验收与演示（章程 §21 的 12 条成功标准、D18 的场景复现）。
**后果**：M0 出口项 "fixture 候选通过全部硬门槛并冻结 manifest v1" 改为对自建仓库执行；fixture 的开发用同一套 brief → Codex → 独立验证流水线（在 Mac 上单独 clone，不进 Axiom 仓库）；D18 的"候选 FlowTask @ b551cfae…"条目视为已被本决定取代。
**取代规则**：更换 fixture 仓库或改变其基线 commit 需新的 fixture-version Decision。

## D40 · M0-10 / M0-11 / M0-12 / M0-13 集成记录：隔离后 hygiene、`axiom.*` 命名空间、打包产物品牌与 `app.asar` 内容契约；M0 出口打包证据 — ACCEPTED（事实记录）

四个任务各经 brief → Codex Worker → 独立验证后 `--no-ff` 合入 main（验证记录在 `.axiom-work/verifications/`）：

- **M0-10 hygiene**（attempt 1，候选 `ef0d1e3a3`，`M0-10-1.md`；合并 `72aa50d74`）：config/.github 中的 cloud 残留、`ci-shard-timings.json` 过期条目、skill 存根、`docs/relay-region-correction/` 删除、feature-wall 的文档链接改经 `resolveProductDocsUrl`（`docsSiteOrigin: null` 时不渲染外链）、`package.json` 元数据（`license: MIT`、`homepage` → `LaPaGaYo/Axiom`、`author: LaPaGaYo`；`name` 仍为 `orca`，待单独决定）、`docs/review-evidence/axiom-m0/vendor-egress-baseline-notes.md`。基线 434 → **430** 对。宿主单测在 `startup-shell-portability.live-shell.test.ts` 上挂起 28 分钟：该文件在 `verify.sh` 里排除并记入 known-environmental。
- **M0-11 `axiom.*` 命名空间**（attempt 1，候选 `e1310d609`，`M0-11-1.md`；合并 `9d7909edd`）：`src/shared/axiom-contract/namespace.ts`（`AXIOM_RPC_NAMESPACE`、12 个方法前缀、保留 CLI 命令名 `mission plan task approval attempt`）、`src/main/axiom/namespace-rpc.ts` 的 `axiom.namespace.get`（params `null`）、与上游 RPC 方法与 CLI 命令的碰撞测试。只是命名空间占位与守卫，不含任何产品行为。
- **M0-12 打包产物品牌**（attempt 1 改字符串；attempt 2 修宿主构建，候选 `05f193fe4`，`M0-12-2.md`；合并 `ddb91bcdd`）：macOS computer-use helper 显示名 `Axiom Computer Use`、主应用六条 `extendInfo` 用途描述与 helper 两条用途描述改为 Axiom 文案、`main.swift` 12 条用户可见字符串；bundle id（`com.lapagayo.axiom.computer-use`）、Swift 模块/产品标识符与源码路径、`orca-computer-use-macos` / `orca-keyboard-layout` / `orca-notification-status` 可执行文件名保持。附带修复：Apple Swift 6.4 / Xcode 26 的 SwiftPM 默认把全部 `--triple` 构建写到 `.build/out/Products/Release`，上游 `build-computer-macos.mjs` 的 lipo 找不到输入——`swift build --help` 含 `--build-system` 时追加 `--build-system native`（`config/scripts/build-computer-macos-swift-args.mjs`，能力检测，旧工具链不受影响）。`verify-main`（M0-10/11/12 sidecar 并集 + 完整 lint）在 `ddb91bcdd` 上通过（失败文件仅 known-environmental）。
- **M0 出口打包检查**（`launchers/pack-unpack.command`、`launchers/e2e-packaged-egress.command`，证据 `docs/review-evidence/axiom-m0/M0-13-packaged-app.md`）：在 `ddb91bcdd` 上 electron-builder `--dir` 出包 `dist/mac-arm64/Axiom.app`，Info.plist 身份全部为 Axiom（`com.lapagayo.axiom`、`Axiom`、URL scheme `axiom`、helper 身份如上）；打包应用在回环录制代理下前台运行 75 s（含聚焦窗口与 onboarding），tally **`{}`**——补上了 D38 留下的"后台 e2e 看不到前台用量轮询与 `gh auth status`"缺口。但解析 `app.asar` 发现 electron-builder 的 `files` 是黑名单且不读 `.gitignore`：`.axiom-work/`（337 MB 日志）、`launchers/`、`test-results/`、`.anti-slop-plugin/`、`dist/` 等和六个工具文件都在包里（895 MB，asar 471 MB、15 个根条目）。
- **M0-13 `app.asar` 内容契约**（attempt 1 候选 `a13675d04`，`M0-13-1.md`，合并 `7a7f17c3e`）：14 条新排除项 + `config/scripts/verify-packaged-app-asar-contents.cjs`（`afterPack` 中只读 asar 头：根目录必须恰为 `out resources package.json LICENSE NOTICE.md`，任何 `.log` / `.axiom-work` / `launchers` / `test-results` / `.git` 路径都拒绝，unpacked 条目同样受检），25 个新测试（含用 electron-builder 真实 `FileMatcher` 验证 `out/mobile-web` 仍打包，D33a）。在候选上真实打包：`[verify-packaged-app-asar-contents] OK`，包 **572 MB**，asar 133 MB、5 个根条目、4,424 个条目、无禁止路径（验证者独立解析头部复核）。合并树全量 vitest（`verify-M0-02-5-20261016-010352.log`：9,896 个文件，33 个失败文件）抓到焦点目标盖不到的一个真回归：`config/scripts/electron-builder-runtime-resources.test.mjs` 两个驱动真实 `afterPack` 的测试没有 `app.asar` 夹具，被新守卫打红 → **attempt 2**（候选 `b3532a7b2`，`--base main`：共享的 `config/scripts/test-support/packaged-app-asar-fixture.mjs` 给两个测试种一个白名单布局的 asar，守卫不变；焦点 73/73、完整 lint 绿；`M0-13-2.md`，合并 `0c5e61560`）。其余 32 个失败文件 = 13 个 known-environmental + 19 个 `config/scripts/mobile-web-app-*-render` 测试——它们在 `mobile/node_modules` 缺失时自动跳过，装上之后需要 Playwright 的 chromium headless shell（`launchers/playwright-install.command` 已装，合并后链式回归里复跑）。 合并后（main `7d07bf3d3`）由 `launchers/chain.command` 一次跑完：M0-10..13 sidecar 并集回归（ratchet 430、`tc` ×3、changed-code 质量门、24 条额外断言、**完整 lint PASS**；焦点单测 1,693 个文件中 6 个失败文件 = known-environmental 的 `skill-recipe-shell` + 5 个需要 Playwright webkit 的 mobile-web 渲染测试（chromium 装好后 19 个里 14 个已转绿；webkit 随后安装））→ 打包（`pack-unpack-20261016-130758.log`：守卫 OK、572 MB、身份不变）→ 打包产物前台抓包 75 s（`packaged-egress-20261016-130840.log`：tally `{}`）。证据文档 `docs/review-evidence/axiom-m0/M0-13-packaged-app.md` 记录 A/B/C 三次打包与两次抓包。

**连带的 hygiene 决定**：装了 `mobile/node_modules`（打包 `build:mobile-web` 需要）之后，`pnpm lint` 的 `audit:code-quality:native` 能解析 mobile 的 import，报出 9 个上游既有的 `import/no-cycle`（`mobile/src/transport/*`、`mobile/src/terminal/document/*`）。上游 CI 在装 mobile 依赖之前跑这一步、其 changed-code 门为此显式 `--allow`，所以从未见过这些告警。为让 `pnpm lint` 不依赖宿主是否打过包，`config/oxlint-code-quality-native-plugins.json` 对 mobile 关掉 `import/no-cycle`（`e66514e7e` + `bc95b92bb`：oxlint 的 override glob 以配置文件所在目录 `config/` 为根，必须写成 `**/mobile/**/*.{ts,tsx}`——在隔离环境对 oxlint 1.85.0 验证过；顺带发现该文件里上游原有的不带 `**/` 的 override（renderer 的 jsx-a11y、mobile 的 exhaustive-deps）从来没有生效，进 hygiene 清单）；mobile 是交付但不维护的代码（D33a），这 9 个环进 hygiene 清单。

**保留的风险/后续**：`CFBundleShortVersionString` 仍沿用上游版本线 1.4.214（首个 Axiom 发布版本需 Decision）；asar 内仍有 2 处 `stablyai` 字符串——`NOTICE.md` 归属（必须保留）与 mobile `ProtocolBlockScreen` 指向上游 releases / App Store 的用户可点链接（hygiene）；`orca-keyboard-layout` / `orca-notification-status` 可执行文件名、NSIS 文案、`package.json.name` 待 hygiene 决定；Windows/Linux 未在此打包；签名/公证不在 M0 范围。流水线教训（已记入 workflow 手册）：任何驱动真实 `afterPack` 的测试必须进 sidecar targets；`attempt.sh` 对 seq>1 现在尊重显式 `--base`（`fb4fbff0f`）；运行中的流水线脚本不能被改写（bash 边读边执行；全部脚本体已包进 `main()`，`5fa35dc7d`）；宿主装了 `mobile/node_modules` 之后全量 suite 还需要 Playwright 的 chromium + webkit（`launchers/playwright-install.command`）。

**同期的 fixture 进展**（D39 的 FT-01）：`LaPaGaYo/flowtask-fixture` 两个 Attempt 后验收（`.axiom-work/verifications/FT-01-2.md`）：219 个受跟踪文件、61 个测试文件、214 + 17 个测试，`verify:fast` ≈ 2.5 s、`verify:full` ≈ 4 s、第二次 `verify:fast` 字节一致，每个导出都有直接测试并由契约测试机械保证；fixture `main` = `60f3824` 已推送。冻结为 v1 等 FT-02。

**修订（2026-11-15，D90，已批准）**：开口项"首个 Axiom 发布版本需 Decision"由 D90 关闭——软件版本从 0.1.0 起，`CFBundleShortVersionString` 随 `package.json` 的 `version`；其余开口项不变（DEF-3）。

## D41 · 托管 CI（GitHub Actions）在 fork 里的职责与裁剪 — ACCEPTED（Henry 2026-10-16：选项 A；B/C 延期到 M1 控制平面代码合入后复审）

**背景**：A-lite 流水线的门禁在 Mac 上本地执行（`verify.sh` / `verify-merged.sh` / 全量 suite / 打包检查），推送 main 从不经过 PR。上游工作流清单（`.github/workflows/`，38 个）按触发方式分：
- **只在 `pull_request` 跑的门禁**：`pr.yml`（lint、anti-slop、code-quality、changed-code 门、分片单测、e2e 等——真正的上游门禁）、`pr-test-loc.yml`、`bun-profile-tests.yml`、`git-command-termination-runtime.yml`、`pi-owner-runtime.yml`、`pi-provider-runtime.yml`、`release-ref-validation.yml`、`performance-contracts.yml`（+ schedule）、`computer-e2e.yml`（+ schedule）。**直接推 main 时一个都不跑。**
- **push main 会跑的**：`ci-cache-warmup.yml`（+ schedule）、`mobile.yml`、`skill-update-roundtrip.yml`（+ merge_group）。
- **按 cron 定时跑、且没有 `github.repository == 'stablyai/orca'` 守卫的**：`ci-cache-warmup`、`computer-e2e`、`e2e`、`node-next-compat`、`packaged-browser-e2e`、`performance-contracts`、`terminal-ime-e2e`、`terminal-perf`——如果仓库不是 GitHub 意义上的 fork（schedule 在 fork 里默认禁用），这些会在 LaPaGaYo/Axiom 上按上游节奏消耗 Actions 分钟数。
- **只手动触发 / 有仓库守卫的**（上游发布基础设施：`daily/hourly/release-mac-build`、`dev-channel-win-build`、`docs`、`homebrew-bump`、`readme-downloads-badge`、`release-policy` 等）：在 fork 里是死代码，无害。
- 只对上游个人分支触发的（`daemon-relocation-spike`、`win-update-e2e`、`win-update-survival-e2e`：`branches: Jinwoo-H/windows-update-survival`）：无害。
会话里没有 LaPaGaYo/Axiom 的 GitHub API 访问权，托管 CI 的实际运行状态只能由 Henry 在 Actions 页查看。

**选项**：
- A（推荐，最小）：把 8 个无守卫的定时工作流和 3 个 push-main 工作流改为仅 `workflow_dispatch`（或加 `if: github.repository == 'stablyai/orca'`），不删文件、不动 `pr.yml`；托管 CI 在 M0–M1 期间只作为手动可触发的第二信号，门禁继续以本地验证记录为准（AGENTS.md 的"独立验证"由 Claude 在 Mac 上执行）。Hygiene 任务一次完成，顺带清掉工作流里仍引用已删除脚本/路径的步骤。
- B：给 `pr.yml` 加 `push: branches: [main]`，让每次推送跑上游全套门禁。代价：`pr.yml` 的 changed-code 门用 `github.event.pull_request.base.sha`，push 事件要改用 `github.event.before`；分片单测与 e2e 在 GitHub runner 上每次推送约 1–2 小时、多台 runner；macOS runner 分钟数昂贵；而且上游 e2e 在 fork 环境的通过率未知（我们本地有 13 个已知环境性失败文件，runner 上会是另一组）。
- C：删除全部上游工作流，只留一个 Axiom 自己的 `ci.yml`（lint + tc + 单测分片），在 M1 之后随控制平面代码一起设计。

**决定**（Henry 2026-10-16）：**选项 A**。实施为 hygiene 任务 M0-14：10 个工作流去掉 `schedule:` 与 `push:` 触发（`ci-cache-warmup`、`mobile`、`skill-update-roundtrip`、`computer-e2e`、`e2e`、`node-next-compat`、`packaged-browser-e2e`、`performance-contracts`、`terminal-ime-e2e`、`terminal-perf`），保留 `workflow_dispatch` / `workflow_call` / `pull_request`，不删文件、不动 `pr.yml`；同步更新断言这些触发器的工作流自测（`ci-cache-warmup-workflow`、`skill-update-roundtrip-workflow`、`terminal-ime-e2e-workflow`、`computer-e2e-workflow` 等）。推送 main 之前的门禁仍是本地的 `verify-merged` + 全量 suite + 打包检查。
**延期复审（登记在 `docs/decisions/DEFERRED.md`，不可遗忘）**：B（`pr.yml` 加 push 触发）与 C（Axiom 自己的 `ci.yml`）在 **M1 控制平面代码首次合入 main 之后、M1 出口之前**重新决定；届时需带上 fork 里托管 CI 的实际运行记录（Actions 页）与本地门禁的时长数据。
**取代规则**：B/C 的复审结果以新 Decision（D41a 或独立编号）记录并取代本条的 CI 策略；在那之前任何新增工作流默认只允许 `workflow_dispatch` / `workflow_call` / `pull_request` 触发。

## D42 · fixture-version Decision：Controlled Acceptance Fixture v1 冻结为 `LaPaGaYo/flowtask-fixture` @ `a6a8413`（tag `fixture-v1`） — ACCEPTED（事实记录；执行 D39 的冻结条款，Henry 可在 M0 出口确认时否决）

**背景**：D39 把 fixture 改为自建，并规定「候选通过全部硬门槛并冻结 manifest v1」为 M0 出口项、「更换 fixture 仓库或改变其基线 commit 需新的 fixture-version Decision」。两个 fixture Task 都已走完 brief → Codex Worker → 独立验证 → `--no-ff` 合入 fixture `main` 的流水线：FT-01（应用，`.axiom-work/verifications/FT-01-2.md`，fixture `main` `60f3824`）与 FT-02（五个场景、stub worker、`fixture-manifest.v1.json`、参考 Goal 分解、`qualify` / `scenarios:check`，`FT-02-2.md`，fixture `main` `a6a8413`）。FT-02 的 attempt 1 只败在 `qualify` 的 `fast-identical` 门（oxlint 的 `Finished in <n>ms` 计时行让两次 `verify:fast` 输出不等）；attempt 2 只归一化 `Finished in …` 行里的时长片段（文件数与线程数保留），差异时报告首个不同行，并由 `scripts/qualify.test.mjs` 固定下来。

**决定**：fixture v1 基线 = commit **`a6a8413ecdcbbdb1d34f36950ba7e1aaa5a1a642`**（fixture `main`；注释标签 **`fixture-v1`**，标签对象 `ae59963`，由 `launchers/fixture-tag.command` 创建并只推送 `refs/tags/fixture-v1` 这一个引用）；manifest = `fixture-manifest.v1.json`（sha256 `00377615f5273c20c85c528bfe4e45933494853f14fdc90f39fb25e2441afa9d`，`manifestVersion: 1`，`baselineRef: "fixture-v1"`）。硬门槛对照（D18 / 章程 §9）：

| 硬门槛 | v1 实测（验证者独立核对，非 Worker 自述） |
|---|---|
| 许可 | MIT（仓库 LICENSE 与 manifest 一致） |
| 固定版本 | commit `a6a8413` / tag `fixture-v1`；Node 22（`.nvmrc`）、pnpm 10.34.7（`packageManager`）、TypeScript 7.0.2、vitest 4.1.12、oxlint 1.88.0；锁文件已提交且自 FT-01 起字节不变 |
| 确定性检查 | `typecheck` / `lint` / `test:unit` / `build` / `test:integration` 离线可复现；`qualify` 在已提交树上连续 PASS 两次（`fast-identical`：两次 `verify:fast` 输出在归一化计时片段后一致） |
| 时限 | `verify:fast` ≈ 2.5 s（预算 180 s）、`verify:full` ≈ 4.2 s（预算 480 s）、`scenarios:check` ≈ 43 s、`verify:fixture` ≈ 48 s（macOS arm64，12 核） |
| 规模 | 254 个受跟踪文件、62 个 `*.test.ts`（另有 4 个 `scripts/*.test.mjs`）；214 单测 + 20 集成 + 23 脚本测试 |
| 可分解性 | `GOAL.md`「Sprints and planning」→ `scenarios/goal/decomposition.json`：12 个 Task（T01–T12），3 个根 Task 可并行就绪（T01 Sprint 实体与校验、T02 表格 CSV 互换、T03 就绪工作报表），最长依赖链 7，每个 Task 列出允许改动的文件 |
| 预置场景 | S1 `deterministic-failure`（6 步）、S2 `merge-only-failure`（semantic + textual，11 步）、S3 `agent-crash`（crash → 137/SIGKILL + 半写文件无报告、hang → 每秒心跳不退出、succeed，3 步）、S4 `retry`（4 步）、S5 `stale-completion`（5 步）：全部 29 步由 `pnpm run scenarios:check` 机械证明，期望值（含精确的失败测试名与 `git apply --check` 拒绝）写在 manifest；验证者在 Linux VM 上独立复核了补丁序列与 stub worker 的退出码/文件副作用 |

**冻结规则**：V1 期间 Axiom 的验收与演示一律以 `fixture-v1`（manifest 的 `baselineRef`）为基线。任何对基线 commit、manifest、场景补丁或 stub worker 的修改都必须经新的 fixture-version Decision（D42a、D42b…）并产生新 tag（`fixture-v2`…）与新的 manifest 版本号；已推送的 `fixture-v1` 标签不得移动或删除。fixture 仓库的 `main` 之后可以继续演进（例如为 M3/M4 增加场景），但 Axiom 引用的永远是 tag，不是 `main`。

**后果**：M0 出口项「fixture 候选通过全部硬门槛并冻结 manifest v1」完成；章程 §9 的「暂定候选 FlowTask @ b551cfae…」段落改写为冻结后的事实（修订记录第 13 条）；Evidence Deliverable「Controlled Acceptance Fixture 的资格测试记录与版本化 fixture manifest」= `FT-01-2.md` + `FT-02-2.md`（Axiom 仓库）+ `fixture-manifest.v1.json` + `docs/FIXTURE.md` + `REPORT-FT-01.md` / `REPORT-FT-02.md`（fixture 仓库）。

**保留的观察/风险**：S2（semantic a、textual a/b）、S4、S5 的补丁都改 `src/services/date-range.ts` 第 7–10 行——各场景按 manifest 各自在新的基线树上执行，互不影响；但组合演示只能是 S1 + {S2 | S4 | S5} 之一 + S3，不能把 S2/S4/S5 叠到同一棵树上。`qualify` 的 `clean` 门在脏树上必失败（设计如此：Worker 在沙箱里永远过不了它，由 launcher 提交后验证者重跑）。资格测试只在 macOS arm64 上跑过，Linux/Windows 宿主的时限未测（manifest 预算留了 ≥ 60× 余量）。Worker 的负面对照（改掉 S1 补丁的故意缺陷后 `scenarios:check` 在 `one-failure` 步失败）记录在 `REPORT-FT-02.md`，验证者未重复执行。

**取代规则**：更换仓库、基线 commit、manifest 版本或场景集合需新的 fixture-version Decision；本条不取代 D39 的分工（Orca 式合成仓库继续用于 M1–M4 的单测 / e2e）。

## D43 · M0 出口检查清单 — ACCEPTED（Henry 2026-10-17：M0 关闭）

**背景**：章程 §9 定义 M0 = 新产品身份与网络隔离（品牌、更新源、telemetry、第三方 notice、网络出口清单与断言测试）；D18 追加 fixture 资格测试；D40 追加打包证据；`DEFERRED.md` 要求里程碑出口逐条核对延期事项。下表逐项对照，每项都指向独立验证记录（`.axiom-work/verifications/`）或证据文档，没有一项靠 Worker 自述。

| 出口项 | 证据 | 状态 |
|---|---|---|
| 产品机器身份（bundle id、URL scheme、CLI / 可执行名、发布仓库） | M0-02（`M0-02-5.md`，D21）；打包产物 Info.plist 身份全部为 Axiom（`docs/review-evidence/axiom-m0/M0-13-packaged-app.md`） | 完成 |
| 更新源、changelog / nudge、插件 kill-list、反馈与崩溃上传、官方诊断 | M0-03（`M0-03-2.md`） | 完成 |
| 产品 telemetry 移除 | M0-04（`M0-04-4.md`，D25） | 完成 |
| 品牌与文案：应用 / CLI / 文档站 / README / attribution notice、`orca://` 残留；打包 helper 显示名与权限提示文案 | M0-05a、M0-05b-1、M0-05b-2（D32）；M0-12（`M0-12-2.md`） | 完成；asar 内仍有 2 处 `stablyai`（`NOTICE.md` 归属必须保留；mobile `ProtocolBlockScreen` 的上游链接 = hygiene） |
| 云服务 / 插件市场 / 技能来源纳入产品出口策略 | M0-06a、M0-06b | 完成 |
| 上游云基础设施树与原生移动发布 CI 移除 | M0-07（D33 / D33a） | 完成 |
| 网络出口清单 + 断言测试 | vendor-egress ratchet 基线 430 对（M0-10）；冷启动 / 空闲零出口（M0-08 FAIL for cause → M0-09 PASS，D37 / D38）；打包产物前台 75 s 抓包 tally `{}`（D40） | 完成 |
| `axiom.*` RPC 命名空间与 CLI 命令名无碰撞 | M0-11（`M0-11-1.md`） | 完成 |
| 打包产物内容契约（`app.asar` 根目录白名单、禁止路径守卫） | M0-13 两个 attempt（`M0-13-1.md`、`M0-13-2.md`）：572 MB、asar 5 个根条目、守卫 OK | 完成（仅 macOS arm64；签名 / 公证与 Windows / Linux 打包不在 M0 范围） |
| 托管 CI 策略 | D41 选项 A → M0-14（`M0-14-2.md`）；B / C = DEF-1 | 完成（DEF-1 在 M1 复审） |
| Controlled Acceptance Fixture 资格测试 + manifest v1 冻结 | FT-01、FT-02、D42（`fixture-v1`） | 完成 |
| 三份文档（`docs/GLOSSARY.md`、`docs/PROJECT_CONSTITUTION.md`、`docs/reference/orca-mapping.md`）与 `AGENTS.md` | 已在仓库 | 完成（落位规则 D13 仍 PROPOSED，随 M1 前置 Decision 一并拍板） |
| 延期事项核对（`DEFERRED.md`） | DEF-1（M1 控制平面首次合入后）、DEF-2（M1 Settings UI 排期时）、DEF-3（首个发布版本前）全部 OPEN，触发点都在 M0 之后 | 核对完成，不阻塞 |

**明确留到 M0 之后的**：Windows / Linux 打包与签名 / 公证；`package.json.name`、`CFBundleShortVersionString`、`orca-*` helper 可执行文件名与 NSIS 文案（DEF-3）；mobile 代码的 9 个 `import/no-cycle` 与 `ProtocolBlockScreen` 上游链接（hygiene 清单）；上游 `typecheck:e2e` 在 main 上本就红（hygiene）。

**决定**（Henry 2026-10-17）：确认上表，**M0 关闭**（Axiom main `3a5c63832`，fixture `fixture-v1`）。M1 的前置 Decision D6a、D7a、D9–D16 已于 2026-10-17 全部 ACCEPTED，M1 的任务分解随后以 brief 形式提出。
**取代规则**：无。M0 之后发现的 M0 范围内缺口以新的 M0-nn Task 记录并在本条下追加一行，不重开里程碑。

## D44 · M1（Mission Facade）任务分解与顺序 — ACCEPTED（Henry 2026-10-17）

**背景**：M0 已关闭（D43）；M1 的前置 Decision D6a、D7a、D9–D16 已全部拍板。架构 §20 给出 M1 的范围与三条出口标准，但没有可执行的 Task 粒度。
**决定**：M1 按 `docs/plans/M1.md` 的 10 个 Task 执行：M1-01 D14 映射核实 spike（只写测试与报告，不改生产代码；结论若推翻 D14 则记 D14a）→ M1-02 共享契约 → M1-03 迁移 v43（一次建全 `orca-mapping.md` §6 的 side table，之后只 additive 加列）→ M1-04 AxiomStore → M1-05 MissionController 与状态机（不启动 Attempt）→ M1-06 `axiom.mission/goal/plan/task` RPC + 契约栅栏 / 幂等收据 + CLI → M1-07 admission 守卫（映射 §4b 全部拦截点）→ M1-08 run mailbox 消费者骨架 + RecoveryService（M1 子集）→ M1-09 Mission Home + Task 列表 → M1-10 在 `fixture-v1` 上的出口 e2e、`docs/reference/control-plane.md`、DEF-1 复审。M1 不含 Planner：Plan 经 CLI / RPC 以 JSON 喂入（fixture 的 `scenarios/goal/decomposition.json` 即 M1 的参考 Plan），M2 再接 Planner。M1 出口标准 = 架构 §20 的三条 + `DEFERRED.md` 逐条核对。
**理由**：每个 Task 一次 Codex attempt 可完成、可独立验证并有明确 sidecar 门；把最大的不确定性（Control Plane 以什么身份接入内核）放在第一个 Task 用测试钉住；schema 一次到位避免 M2–M4 反复 bump `SCHEMA_VERSION`。
**后果**：`docs/plans/M1.md` 是 M1 的 PlanRevision 等价物（Axiom 自身的 Control Plane 尚不存在）；brief 在 `.axiom-work/briefs/M1-nn.md`，验证记录在 `.axiom-work/verifications/`；分解的拆分 / 合并 / 新增以本条下的修订行记录，不重写本条。
**取代规则**：M1 出口 Decision 记录实际完成情况并关闭本条；范围变更经修订行。

## D45 · DEF-1 复审：托管 CI 的后半部分 — ACCEPTED（Henry 2026-10-17：A + C-lite）

**背景**：D41 选了 A（本地门禁为权威，上游工作流原样保留、只在 PR 上触发），并把 B / C 延到 M1 控制平面代码合入后复审（DEF-1）。触发点已到：M1-01～M1-10 全部合入 main。复审数据（2026-10-17）：

| 数据 | 事实 |
|---|---|
| fork 的 Actions 运行记录 | `GET repos/LaPaGaYo/Axiom/actions/runs` → `total_count: 0`：fork 上从未跑过任何托管工作流（上游 40 个工作流都是 `pull_request` / `workflow_dispatch` / 带 paths 过滤的 `push`；Axiom 直接推 `main`、不走 PR），托管 CI 目前贡献 0 信号，分钟数 0 |
| 上游 `pr.yml` 的体量 | 1,197 行、约 14 个 job：code_paths 守卫、static analysis（≈ 20 项 check / ratchet / verify）、typecheck（`ubuntu-24.04-arm`）、git compatibility、codex index-heal、xterm patch sync、shell contracts、`unit-tests.yml` 8 分片、orcad browser provider、mobile web bundle、cross-version wire、managed hooks Node 18；changed-code 门依赖 `github.event.pull_request.base.sha` |
| 本地 attempt 门禁（57 次 launcher 验证：M0 44、M1 13，`docs/review-evidence/axiom-m1/M1-exit-e2e.md#local-gate-timings`） | M1 中位数：unit（定向 targets）5 s、typecheck 0–1 s（增量缓存）、changed-code quality 2 s、完整 lint 80 s、墙钟 94 s；renderer 任务 141–188 s。固定成本 = 完整 lint |
| 合并树检查 `verify-main`（M1 十个 sidecar 的并集 + 完整 lint，main `4db3ad86c`，`verify-merged-4db3ad86c-20261017-045350.log`） | 1,739 个测试文件 / 16,235 个测试：16,214 通过、20 skipped、1 失败 = 已登记的环境性 flake `src/main/ipc/pty-runtime-hidden-at-spawn-mark.test.ts`（定向重跑 8/8 绿）；unit 142 s，extras 全过，lint 82 s，墙钟约 4 min |
| 全量 suite（`pnpm test` on main `4db3ad86c`，`fullsuite-main-20261017-045905.log`） | 9,943 个测试文件：9,852 通过、79 skipped、11 失败——全部在已登记的 known-environmental 列表上（与 M0-09 的全量基线集合相同）；1 个未跑 = 会挂起宿主的 `src/shared/startup-shell-portability.live-shell.test.ts`（verify.sh 一直排除它，fullsuite 启动器已同步排除）；94,245 个测试：93,635 通过、25 失败（全在那 11 个文件里）、1 expected fail、513 skipped；约 14 min 墙钟（04:59–05:13）。M1 没有引入新失败 |
| 只能在宿主跑的部分 | Electron e2e（headless，`ORCA_BACKGROUND_LAUNCH=1`）与 fixture 出口 e2e（`AXIOM_FIXTURE_REPO`）：Worker 沙箱不能启动 Electron（SIGABRT）/ 不能绑 socket；Linux CI 需要 xvfb 才能跑 Electron |

**选项**：
- **A（维持）**：只靠本地 launcher 门禁。成本 0；风险：单机、单平台（macOS arm64），没有第二台机器的独立信号。
- **B**：上游 `pr.yml` 加 `push: branches: [main]`：每次推送跑完整上游矩阵（估 60–120 runner-min / push，含 ARM runner；含依赖宿主环境的 suite，flake 风险），changed-code 门要改成 `github.event.before`，并且改动上游工作流文件会增加 rebase 冲突面。
- **C**：删上游工作流、只留 Axiom 自己的 `ci.yml`：丢掉全部上游覆盖，对上游的 diff 大，rebase 代价高。
- **A + C-lite（建议）**：A 继续作为权威门禁；只**新增一个** Axiom 自己的小工作流 `.github/workflows/axiom-ci.yml`（`push: branches: [main]` + `workflow_dispatch`；`ubuntu-latest`、Node 24、`pnpm install --frozen-lockfile`）：`pnpm tc:node && pnpm tc:cli && pnpm tc:web`、`pnpm lint`、`pnpm test src/main/axiom src/shared/axiom-contract src/main/runtime/rpc/methods/axiom src/cli/specs src/cli/handlers/axiom src/renderer/src/components/missions src/renderer/src/lib/axiom-client.test.ts tests/e2e/helpers/fixture-plan-proposal.unit.test.ts`。估 6–10 min / push，Linux 上的第二信号，不碰任何上游工作流文件（它们保持 PR-only 休眠，rebase 零冲突）。前提：Henry 在 fork 的 Settings → Actions 里启用 Actions（fork 默认关闭）。fixture 出口 e2e 在 M1 仍只在宿主跑；若第二信号证明有用，M2 再加 xvfb 的 Electron e2e job。

**决定**（Henry 2026-10-17）：**A + C-lite**。本地 launcher 门禁仍是权威；新增 `.github/workflows/axiom-ci.yml` 作为 Linux 上的第二信号，由 M2-00 hygiene Task 提交（brief 由 verifier 写，Worker 实现，launcher 验证）；上游工作流文件一律不动。`DEFERRED.md` 的 DEF-1 改为 `RESOLVED (D45)`。前提动作（Henry）：在 fork 的 Settings → Actions 启用 Actions。
**取代规则**：CI 策略再变更以新 Decision 取代本条；D41 的 A 部分不受影响。
- **首次托管运行记录（2026-10-17）**：run #1 `39055324479`（main `0b4a67ced`，M2-00 合入）：Lint 3 m 17 s 绿、Axiom tests 1 m 18 s 绿、Typecheck 54 s **红**（真实类型错误，见 D46 修订行 / M1-11 / D47）；run #2 `39057000785`（main `c305070cd`，M1-11 合入）：**全绿**，Typecheck 110 s、Lint 198 s、Axiom tests 68 s，总时长 3 m 21 s。第二信号已就位：每次推送 main 约 3.5 min，三个 job 并行。
- **修订（2026-10-22，Henry："可以"）**：run #42 `39713647893`（main `22f8c66171`，纯文档提交）三个 job 都在依赖安装第一步失败——`pnpm/setup@v2` 从 registry.npmjs.org 下载 pnpm 12.0.0 / `@pnpm/exe.linux-x64` 30 s 超时，49 s 内结束、没有任何检查运行；四小时前的 #41 为绿，查不到对应的公开事故。改动：① 三个 job 的 `runs-on` 由 `ubuntu-latest` 钉为 `ubuntu-24.04`（GitHub 通知 `ubuntu-latest` 自 2026-10-19 起迁到 Ubuntu 26，镜像换代可能影响原生模块与 Electron 构建；迁移改为主动决定）；② 共享安装步骤（上游 composite action `install-node-dependencies`，不改动）在 `axiom-ci.yml` 里最多运行两次：第一次 `continue-on-error`，失败则等 30 s 重跑，重跑失败 job 失败；其后的检查步骤仍禁止 `if` / `continue-on-error`；`config/scripts/axiom-ci-workflow-contract.test.mjs` 同步改为固定这一形态，`docs/reference/ci-runner-efficiency.md` 记一句。D45 的"第二信号"定位不变。


## D46 · M1 出口检查清单 — ACCEPTED（Henry 2026-10-17：M1 关闭）

**背景**：架构 §20 给 M1 三条出口标准；D44 要求出口 = 三条 + `DEFERRED.md` 逐条核对；`docs/plans/M1.md` 另要求 M1-05 之后每次合入跑 `verify-main`、M1-08 之后跑一次全量 suite。下表逐项对照，每项都指向独立验证记录（`.axiom-work/verifications/`）或证据文档，没有一项靠 Worker 自述。M1 的十个 Task 共 15 个 attempt，全部在 2026-10-17 00:40–04:50 内完成并合入（main `4db3ad86c`）。

| 出口项 | 证据 | 状态 |
|---|---|---|
| 出口 1：应用重启后 Mission / GoalRevision / PlanRevision / Task / stage 不丢 | M1-08 文件 DB 重启测试（`control-plane-boot.test.ts`，`M1-08-2.md`）；M1-10 在 `fixture-v1` 上的宿主 e2e：关闭并在同一 profile 重启，`mission show` / `goal show` / `plan show` / `task list` 载荷逐字节相同、Mission `EXECUTING`、`recovery.run_binding_lost` 0、Mission Home 与 Task 表文本相同（`M1-10-2.md`；`docs/review-evidence/axiom-m1/M1-exit-e2e.md` 实测表） | 完成 |
| 出口 2：直接 `orchestration.taskUpdate` / `workerStart` / `reset` 打 Mission Run 被拒 | M1-07 RPC 级：绑定 coordinator 的 `taskUpdate` / `workerStart` / `dispatch` / `reset` → `mission_managed`，状态快照不变（`admission-rpc.test.ts`，`M1-07-1.md`）；M1-10 真实 CLI：`reset --tasks` → `mission_managed`，`task-update` / `worker-start` → `no_active_sender_terminal`（CLI 身份层，命令未到 runtime；三层拒绝：CLI 身份 → runtime Run 绑定 `run_required` / `consumer_fenced` → Mission 守卫），前后 CLI 快照与 Mission 状态不变 | 完成（CLI 只能到达第一层；bound-coordinator 路径由 RPC 测试证明） |
| 出口 3：映射 §4b 每个拦截点有测试 | M1-07 四个测试文件 `src/main/axiom/admission/{mission-managed-run-guard,admission-rpc,admission-run,admission-message}.test.ts`（含非 Mission Run 对照） | 完成（M2 需把 `workerStop` / `workerAbandon` / `workerRelease` / `workerRetain` / `workerTerminalUserInput`、`ask` / `reply`、群发路由、federation 纳入守卫评审） |
| D14 映射核实 spike | M1-01（`M1-01-1.md`，`docs/review-evidence/axiom-m1/D14-session-party-spike.md`）：合成 `axiom-mission-<uuid>` session party 成立，D14 保留 | 完成 |
| 共享契约（枚举与术语表一一对应、PlanProposal / DAG 校验、params / 响应 schema） | M1-02（`M1-02-2.md`；glossary parity test） | 完成 |
| Schema v43：映射 §6 的 17 张 side table 一次建全，之后只 additive | M1-03（`M1-03-2.md`；`axiom-tables-migration.test.ts`） | 完成（M1 业务写入 7 张；其余 10 张只建表） |
| AxiomStore（zod 行校验、savepoint 事务） | M1-04（`M1-04-1.md`） | 完成 |
| MissionController：Mission / Goal / Plan 生命周期、Task 物化、readiness 重算、`previous_status` / `previous_stage` | M1-05（`M1-05-1.md`） | 完成（不启动 Attempt；`blockingQuestionOrApproval()` 为 M1 存根） |
| `axiom.mission/goal/plan/task` RPC + 契约栅栏 / 幂等收据 + CLI | M1-06（`M1-06-1.md`） | 完成 |
| run mailbox 消费者骨架 + RecoveryService（M1 子集）+ 桌面 / daemon 启动接入 | M1-08（`M1-08-2.md`） | 完成（`reconcileAttempts()` 空钩子；250 ms 固定退避与 audit 扫描去重是 M2 的上限） |
| Mission Home + Task 列表（missions 视图、envelope 客户端、stage 文案、headless e2e） | M1-09（`M1-09-2.md`；宿主 e2e `mission-home-task-list.spec.ts` PASS） | 完成（Settings → Shortcuts 文案副作用与一处注释重复词 → M2 UI Task） |
| `docs/reference/control-plane.md`（AGENTS.md Required Reading）+ 映射 §2 / §4a / §4b / §4c / §6 / §8 回填 | M1-10（`M1-10-2.md`） | 完成 |
| 合并树检查 `verify-main`（M1 十个 sidecar 并集 + 完整 lint） | main `4db3ad86c`：1,739 文件 / 16,214 通过 / 1 失败 = 已登记环境 flake（`verify-merged-4db3ad86c-20261017-045350.log`） | 完成 |
| 全量 suite（`pnpm test`） | main `4db3ad86c`：9,943 文件：9,852 通过 / 79 skipped / 11 失败（全部 = known-environmental 基线，与 M0-09 全量基线相同）/ 1 未跑（已知挂起的 live-shell suite，verify.sh 一直排除）；93,635 测试通过；无新失败（`fullsuite-main-20261017-045905.log`） | 完成 |
| 延期事项核对（`DEFERRED.md`） | DEF-1 触发点已到 → D45（待 Henry）；DEF-2 的触发点（Settings / Integrations UI 排期）M1 未触及，OPEN；DEF-3（首个发布前）OPEN | 核对完成（DEF-1 与本条同时决定） |

**明确留到 M2 的**（均已写入各验证记录的 Observations 或 `docs/plans/M1.md`）：`MissionSummary` 不含 Run id 与暂停 / 阻塞 reason（renderer 已预留可选字段）；readiness 的 Question / Approval 存根与预算 / 并发 enforcement；consumer 退避与去重策略；Attempt 身份（= dispatch id）与 attempt-launcher seams（`startLocalWorker` additive 入参）；Planner；Settings 文案恢复 Apple 名称 + 注释笔误；UI 选择不跨重启、无轮询；出口 e2e 增加 Attempts / submissions / bound-coordinator 路径；环境 flake `pty-runtime-hidden-at-spawn-mark.test.ts` 在满负载时再现（3/4 次广泛运行失败、定向 8/8 通过）→ M2 hygiene 调查；上游 `typecheck:e2e` 基线 214 条（hygiene）。

**决定**（Henry 2026-10-17，回复"D43确认"——D43 已于 M0 关闭时接受，按上下文记为对本条的确认）：确认上表，**M1 关闭**（Axiom main `4db3ad86c` = M1-10 合入；本条与 D45 的文档提交在其后，fixture `fixture-v1`）。M2 的任务分解随后以 `docs/plans/M2.md` + Decision 提出（Scheduler / AgentSpec / ContextPackage / Attempt / Worker / Submission / Candidate；Planner 接入；admission 扩展）。
**取代规则**：无。M1 之后发现的 M1 范围内缺口以新的 M1-nn Task 记录并在本条下追加一行，不重开里程碑。
- **修订 2026-10-17（M1-11）**：首次托管 Axiom CI 运行（run 39055324479，main `0b4a67ced`）的 typecheck job 失败：`src/main/runtime/rpc/methods/ui-state-schema-parity-checks.ts(33,7)` 的值域 parity 断言——M1-09 把 `missions` 加进了 `TopLevelView` 与 `TOP_LEVEL_VIEW_LOOKUP`，没加进 RPC 的 `TopLevelViewSchema`（`src/shared/rpc-contract/client-ui-params.ts`）。本地 launcher 的 `tc:node` 九个 attempt 都是 1 s 的增量运行（stale `config/tsconfig.node.tsbuildinfo`），清缓存后 8 s 即复现同一错误。以 M1-11 修复（一行 + 运行时守卫测试），不重开 M1；流水线侧见 D47。

## D47 · 本地 typecheck 门禁改为清缓存运行（事实记录，2026-10-17）

**背景**：D45 的第一次托管运行就抓到一个本地门禁漏掉的真实类型错误（见 D46 修订行）。原因是三个 tsconfig 都是 `composite`，`config/tsconfig.*.tsbuildinfo` 让 `pnpm tc:*` 在 1 s 内返回，且对跨文件的类型级断言（`AssertNoMissingValues`）没有重新检查。
**决定**：`.axiom-work/verify.sh` 在三个 typecheck 门之前 `rm -f` 这三个 `tsbuildinfo` 缓存（干净的 `tc:node` 在验证者的 Mac 上 8 s；`verify-merged.sh` 复用同一脚本，自动获得）。托管 `axiom-ci.yml` 的 typecheck job 本来就是干净 checkout，保持不变。
**后果**：每个 attempt 的验证多出十几秒；M1-01～M1-10 的 typecheck PASS 记录只证明增量检查通过，M1-11 之后才是干净检查。首次托管运行的 lint（3 m 17 s）与 Axiom tests（1 m 18 s）job 绿；typecheck job 在 M1-11 合入后的第二次运行中核验。
**取代规则**：无。

## D48 · Planner v1 的形态：经 attempt-launcher 启动的只读规划 Agent，提案只能走 `axiom plan propose` — ACCEPTED（Henry 2026-10-17）

**背景**：架构 §7 第一步是"Planner 分析代码库与约束（只读 worktree）→ `axiom.plan.propose`"；M1 没有 Planner，计划由人用 JSON 喂入（D44）。M2 要接 Planner，但 V1 不新增 API key 存储、不新增 provider 适配层（§16.4），Mission Intelligence 的模型调用必须经现有 provider 适配层。
**决定**：Planner v1 = 一个 `role: planner` 的 AgentSpec，由与 Worker 相同的 attempt-launcher 在只读 planner worktree（`axiom/planner/<missionId>/<n>`，从集成基线创建；`permissions.write = []`）里以用户已有的 A 级 provider（结构化会话：Codex / Claude Code）启动；它的首条 prompt = Goal 正文 + 仓库规则 + PlanProposal JSON 契约 + `axiom plan propose --mission <id> --file <path>` 配方；提案只能经现有 `axiom.plan.propose` 进入（`provenance.kind = 'model'`），Mission `ANALYZING → PLAN_REVIEW`，批准仍由人在 Plan review 里完成（自动批准是 policy 项，M5 再议）。Planner 的 Attempt 结束后 worktree 释放；Planner 对权威状态没有任何直接写路径；其 diff 必须为空。启动入口 RPC `axiom.mission.plan`（CLI `axiom mission plan --mission <id>`）。
**备选**：(a) 进程内直接调 provider API 生成计划——V1 无 API key 存储，且绕过 Worker 通道的 capability / 收据；(b) 把 Planner 做成单独子系统——重复 launcher / worktree / 观测机制。
**后果**：Planner 复用 Scheduler 之外的直接启动路径（不占 Task 并发额度，但受 Mission 总 Attempt 预算约束）；`attempt_bindings` 需要能表示非 Task 的 planner 绑定（M2-09 的 brief 决定表示方式，不改 CHECK 枚举）；Planner 质量不在 M2 出口标准内（只要求 schema-valid、无环、≥ 1 根），M5 的 replanning 复用同一入口。
**取代规则**：Planner 改为进程内模型调用或多轮规划需新 Decision 取代本条。

## D49 · 确定性测试 provider（fake agent）用于 e2e 与宿主回归 — ACCEPTED（Henry 2026-10-17）

**背景**：M2 出口要证明 3 个 Attempt 并行 `RUNNING → SUBMITTED`、非法 Submission 被拒、重启不重复启动。真实 provider 不确定、有成本、沙箱里跑不了；Orca 自己的 e2e 已有 fake agent 机制（`tests/e2e/helpers/fake-agent-command-override.ts`、`golden-stub-agent.ts`：用 `ORCA_*` 启动覆盖把 `codex` 命令换成脚本）。fixture v1 自带确定性 stub Worker（`scenarios/stub-worker/worker.mjs`：按场景打补丁、写 `REPORT.md`，可 crash / hang）。
**决定**：e2e 与宿主回归使用"测试 provider"= Orca 的 fake-agent 启动覆盖 + 一个脚本化 agent：读 preamble 里的 Attempt 身份与 capability，在 Attempt worktree 里执行 fixture 的 stub Worker（`--scenario <按 Task 映射> --attempt <seq>`），然后调用 `axiom attempt submit --dispatch-capability …`（可按场景改为 `ask` / `blocked` / 直接退出 / 挂起）。它只存在于 `tests/e2e/` 与 fixture，**产品里没有这个 provider**，AgentFactory 的 provider 清单不包含它；M2 出口的"三种 provider"中它算一种，其余两种必须是真实 provider。
**后果**：出口 e2e 可在宿主确定性运行（验证者的 chain）；真实 provider 的 smoke（Codex 必有）作为补充证据而非唯一证据；D18 的 fixture 场景（retry / stale-completion / agent-crash / deterministic-failure / merge-only-failure）从 M2 起逐个被 e2e 消费。
**取代规则**：无；测试 provider 的协议随 Worker 通道变化而更新。

## D50 · `REQUEST_SUBTASK` 的 V1 策略：落为待决项，确定性检查通过且 policy 允许时才自动建 Task — ACCEPTED（Henry 2026-10-17）

**背景**：Constitution / AGENTS.md：Worker 不得直接派生 Worker；`REQUEST_SUBTASK` 由 Control Plane 在检查范围、深度、重复、依赖、成本、权限后决定是否建 Task。M2 要实现动词与检查，但 Planner / replanning（M5）与 Approval（M4）还不在。
**决定**：V1 的 `REQUEST_SUBTASK` 处理 = (1) 消息持久化（`payload.axiom.type = REQUEST_SUBTASK`，关联 Task / Attempt）并在 Mission Home 显示为待决项；(2) Control Plane 跑确定性检查：请求的 `scope.allowedPaths` ⊆ 发起 Task 的 scope、嵌套深度 = 1（`nested_worker_max_depth`）、与现有 Task 标题 / scope 无重复、依赖边不成环、Mission 预算仍有余量、发起 Attempt 有效；(3) 全部通过且 `mission_policies.approval_rules.subtaskAutoCreate === true` 时经 `axiom.task.create`（`MINOR_ADJUSTMENT`）物化为 DEFINED Task 并加边 `原 Task → 新 Task`；否则保持待决，由人在 UI 里接受（走同一 `task.create`）或拒绝，审计记录理由；默认 `subtaskAutoCreate = false`。发起 Attempt 不因请求而阻塞，可继续或 `blocked`。
**后果**：M2 不引入递归派生；`axiom.task.create` 在 M2-06 注册；M5 的 replan 分级可以把大量 `REQUEST_SUBTASK` 升级为 `MAJOR_REPLAN` 触发。
**取代规则**：Approval 接入（M4）后，自动建 Task 的条件可改为 policy + Approval；以新 Decision 取代。

## D51 · 集成基线 ref `axiom/integration/<missionId>` 在 `mission start` 时由 MissionController 创建（D6 的细化）— ACCEPTED（Henry 2026-10-17）

**背景**：D6 规定 Attempt 分支从集成基线 `axiom/integration/<missionId>` 创建，基线只由 IntegrationController 写；但 IntegrationController 是 M4 的，而 M2 的 attempt-launcher 已经需要一个基线来建 worktree。
**决定**：`axiom.mission.start`（`PLANNED → EXECUTING`）时，MissionController 以目标分支当前 HEAD 创建 `axiom/integration/<missionId>`（已存在则校验其祖先关系并沿用，不重置）；在 M4 之前该 ref 只读——任何 Attempt、验证或人工流程都不得移动它；M4 的 IntegrationController 接管后是唯一写者（PROMOTED = 前进该 ref）。创建失败（目标分支不存在等）→ `mission start` 失败且 Mission 保持 PLANNED（事务回滚）。
**后果**：D6 的"只由 IntegrationController 写"改读为"创建由 MissionController 在 start 时完成一次，之后只由 IntegrationController 前进"；目标分支漂移（§12.3）仍在 M4 处理。
**取代规则**：无。

## D52 · M2（Planning 与 Agent Factory）任务分解与顺序 — ACCEPTED（Henry 2026-10-17）

**背景**：M1 已关闭（D46）；架构 §20 的 M2 行给出范围与两条出口标准；D46 列出了 M1 遗留给 M2 的项；D48–D51 补齐了 M2 开工前的四个形态决定。
**决定**（Henry 2026-10-17：全部按提议 ACCEPTED，从 M2-01 开始；Mac 上可用的真实 provider：Codex、Claude Code、Gemini CLI）：M2 按 `docs/plans/M2.md` 的 11 个 Task 执行：M2-00 `axiom-ci.yml`（已完成）→ M2-01 内核 seam（`startLocalWorker` 的 service-only additive 入参，D14 适配器）→ M2-02 ArtifactStore + ContextBuilder → M2-03 AgentSpec + AgentFactory + RulesEngine 基线 → M2-04 Scheduler + 事务性 admission + 预算 → M2-05 attempt-launcher + `axiom.attempt.show/list` → M2-06 Worker 通道 `axiom attempt inform/request/blocked/handoff/request-subtask/ask/check` + admission 扩展 → M2-07 `axiom attempt submit` 结算 + Candidate 快照 → M2-08 RecoveryService（Attempt 子集）+ pause / cancel 处置 → M2-09 Planner v1 → M2-10 UI（Attempt 与待决项 + M1 文案遗留）→ M2-11 出口 e2e + 文档 + hygiene。出口标准 = §20 两条 + 重启不重复启动 + §4b 新增拦截点有测试 + 三种 provider（测试 provider 必有，真实 provider 以安装为准）+ `DEFERRED.md` 核对，详见计划文件。
**理由**：先把内核 seam 钉死（最大不确定性），再按 ContextPackage → AgentSpec → admission → launcher → Worker 通道 → 结算 → 恢复的依赖顺序推进；Planner 放在 launcher 与通道之后以复用它们；UI 与出口 e2e 最后。每个 Task 一次 Codex attempt 可完成、可独立验证、有 sidecar 门。
**后果**：`docs/plans/M2.md` 是 M2 的 PlanRevision 等价物；brief 在 `.axiom-work/briefs/M2-nn.md`；验证记录在 `.axiom-work/verifications/`；分解的拆分 / 合并 / 新增以本条下的修订行记录。粗估 3–5 个工作日的流水线时间。
**取代规则**：M2 出口 Decision 记录实际完成情况并关闭本条；范围变更经修订行。
- **修订 2026-10-17（M2-06 拆分）**：M2-06 拆为两个 Task 以保持单次 attempt 可完成：**M2-06a** = Worker 动词 `axiom attempt inform / request / blocked / handoff / request-subtask / check`（dispatch capability 校验、D9 载荷、MessageRouter M2 子集、`axiom.message.list`）+ 映射 §4b 新增拦截点（workerStop / Abandon / Release / Retain / TerminalUserInput、ask / reply、群发、federation）；**M2-06b** = `axiom attempt ask` + `axiom.message.answer`、D50 的确定性检查与 `axiom.task.create`、待决项 `axiom.message.resolve`。顺序 M2-06a → M2-06b → M2-07，其余不变。另记：M2-05 用了 6 个 attempt，其中 3 次是只有宿主才能证伪的 brief 事实（`--effort` 需 `--model`；fleet 投影的 liveness 只看 hook；daemon 让 PTY 跨重启存活），已写入 `.axiom-work/verifications/M2-05-6.md`。
- **修订 2026-10-17（M2-06c 新增，D53）**：在 M2-06b 之后、M2-07 之前插入 **M2-06c** = provider 退休规则（`ProviderFilterReason.retired`、`RETIRED_PROVIDERS = { gemini }`、`preferredProviders` 唯一覆盖、文档示例名改 Antigravity），1 个 attempt；本条决定行中的"Mac 上可用的真实 provider：Codex、Claude Code、Gemini CLI"由 D53 取代为 Codex、Claude Code、Antigravity CLI。
- **修订 2026-10-17（M2-06c 改为 D57）**：M2-06c 的范围由 D53 的 provider 退休规则改为 D57 Worker 认证矩阵的 V1 子集（`not_certified`、`endpointProfile`、产品内置的四个 `provisional` 组合）；brief 待恢复开发时重写。

## D53 · Gemini CLI 退役与 Antigravity CLI 接替（provider 退休规则）— ACCEPTED（Henry 2026-10-17）

**背景**：Google 于 2026-06-18 停止为个人账号（AI Pro / AI Ultra / 免费层）提供 Gemini CLI 服务（google-gemini/gemini-cli discussion #28017）；企业 Gemini Code Assist 许可与 API key 认证不受影响；替代品为 Antigravity CLI（二进制 `agy`，安装脚本 `https://antigravity.google/cli/install.sh`，安装时迁移 Gemini CLI 的 skills / MCP / agent profiles）。Orca 上游早已把它建模为 `antigravity` TuiAgent（`detectCmd: 'agy'`、`preflightTrust`、粘贴节流），Axiom 的 `DEFAULT_ORDER` 自动包含它。但 Henry 的 Mac 上 `gemini` 0.46.0 仍装在 `/opt/homebrew/bin/gemini`，M2-03 的 provider 选择按"已安装"把它排进候选——Scheduler 可能把 Task 派给一个无法启动的 provider，白白消耗 attempt。
**决定**：Axiom 增加 provider 退休规则：`ProviderFilterReason` 新增 `retired`（枚举与过滤顺序 `not_installed → retired → disallowed → tier_too_low`，取第一个命中）；`src/main/axiom/agent-factory/provider-selection.ts` 维护 `RETIRED_PROVIDERS`（首批：`gemini`，since 2026-06-18，附原因）；已安装的退休 provider 默认过滤，**唯一**解除方式是 Mission 的 `routing.preferredProviders` 明确点名（API key / 企业账号用户）。`TUI_AGENT_CONFIG` 与 Orca 探测层不改（上游职责）。Henry 机器的真实 provider 清单改为 Codex、Claude Code、Antigravity CLI（取代 D52 决定行中的 "Gemini CLI"）；章程 V1 出口第 4 条与架构文档里的示例名 "Gemini" 改为 "Antigravity（原 Gemini CLI）"，"至少三种 provider 各完成一次 Attempt"的要求不变。实现为 **M2-06c**（排在 M2-06b 之后、M2-07 之前，1 个 attempt）。
**备选**：(B) 只卸载本机 Gemini CLI、不改代码——对一台机器有效，对产品无效（任何装过 gemini 的用户都会撞上死 provider）；(C) 并入 M2-11 hygiene——期间 e2e / fixture 需用 `disallowedProviders: ['gemini']` 兜底，且 M2-09 Planner 与 M2-11 出口 e2e 会在真实机器上先碰到它。
**理由**：退役是产品级事实而非单机配置；规则确定性、可审计（`selection.filtered` 留痕）、可覆盖（显式偏好），符合"Decision Engine 只对过滤后的闭集排序"的边界；改动小（一个枚举值、一个常量、一个过滤分支）。
**后果**：`AgentSpec.selection.filtered.reason` 枚举变化 → 术语表 §4.13 增加 `ProviderFilterReason` 行；M2-03 测试里 tier-B 示例改用 `antigravity`；M2-11 出口 e2e 在 Henry 机器上应看到 `gemini` 被记为 `retired`、`antigravity` 可被选中。Codex 流水线不受影响（Axiom 自身的 Worker 仍是 Codex；`~/.codex/config.toml` 自 2026-10-17 18:00 起 `model_reasoning_effort = "max"`）。
**取代规则**：Google 恢复个人账号服务，或 Orca 上游在 `TUI_AGENT_CONFIG` 中引入 provider 生命周期标记时，由新 Decision 收缩或移除 `RETIRED_PROVIDERS`。
- **修订 2026-10-17（D57）**：退休名单机制由 D57 的认证矩阵取代——gemini 不在矩阵中即不可用，过滤原因改为 `not_certified`（不再新增 `retired`）；Gemini CLI 停服与 Antigravity 接替的事实、文档示例名改动保留；M2-06c 改为实现 D57 的 V1 子集。

## D54 · Skills 分配：按 agent 分工预配 skill 包、人工确认后生效；实施延期（DEF-4）— ACCEPTED（方向，Henry 2026-10-17）

**背景**：2026-10-17 架构对齐时 Henry 提出希望系统（含 Jev）能"分配 skills"。现有设计没有 skills 这一一等概念：AgentSpec 的 `capabilities` 由 Task 的 scope 路径确定性推导（M2-03）；ContextPackage 只有强制集 + 排序候选集（M2-02）；provider 侧的 skills（Orca 的 skill recipes、各 CLI 的项目级 skills 目录，例如 Codex Worker 用的 `branch-finish`）属于 Worker plane，Axiom 目前不干预。可借鉴的外部做法：AICU-Graph 用角色 YAML 引用 `skills_dir` 与 MCP 名，运行时把 skill 目录 symlink 进各 CLI 的项目级 skills 目录（评估见项目文档 `claude/external-projects-review-v1.md`）。
**决定（方向）**：skills 按 **agent 分工（角色）预配**，不由模型逐 Task 临场挑选：引入版本化、内容寻址的 **RoleProfile**（角色 → skill 包 + MCP 服务器 + 角色规则）；AgentFactory 把 RoleProfile 解析出的 skills 写进 AgentSpec（新字段 `skills`，与 `capabilities` 并列，进入 spec 的内容寻址）；attempt-launcher 在 Attempt worktree 中按 provider 把 skill 目录物化到该 CLI 的项目级 skills 目录（复用 Orca 既有的 skills 安装与 manifest 校验，不新造一套）。**人工确认**：RoleProfile 由用户维护与批准（作为 Mission policy 的一部分，改动走 `policy.updated` 审计）；Planner 提案的每个 Task 带 `role`，PlanRevision 的批准即确认该分工与对应 skill 包；RulesEngine 基线按角色匹配，Jev 之后只对候选 skill 做 advisory 排序（D8、不变量 10）。Worker 不能自行扩展 skills——等同权限扩展，需 Approval。
**实施**：延期，登记 **DEF-4**；触发点 = M2-09 Planner brief 定稿前（Task spec 需带 `role`）且 M3 Reviewer 角色落地前。在此之前 Worker 只用 provider 自带或用户机器上已有的 skills。
**理由**：角色级预配确定、可审计、可复现（内容寻址进 AgentSpec）；逐 Task 由模型临场挑 skill 既难验证，又把权限面交给了模型，违反"LLM 提议、Control Plane 授权"的不变量 1。
**取代规则**：DEF-4 复审时的 Decision 决定 RoleProfile 的 schema、存储与 UI 入口；Jev 参与 skill 排序需单独 Decision。

## D55 · 长期演进原则：借用的组件放在接口之后、按子系统逐步换成 Axiom 自有实现；CodeGraph 先内置 — ACCEPTED（方向，Henry 2026-10-17）

**背景**：2026-10-17 架构对齐。Henry 定下两条长期方向：(1) CodeGraph 现在内置进产品（代码智能数据源），之后换成 Axiom 自己的实现；(2) Orca 的代码随着 Axiom 推进逐步被 Axiom 自有实现取代，最终整个产品都是 Axiom 自己的东西。现状：main 与 upstream/main（stablyai/orca，2026-09-26 `3eb1adec2`）的 merge-base 就是该上游头，fork 之后未再同步；Axiom 在其上 318 个提交、与上游相差 2,598 个文件——Control Plane 全部是 Axiom 代码（`src/main/axiom/` 112 个文件、`src/shared/axiom-contract/` 33 个），其余多为 M0 的品牌与网络隔离；执行内核 `src/main/runtime/` 有 128 个文件改动（Axiom RPC 注册、M1-07 / M2-06a 的 §4b 拦截点、M2-01 的 service-only seam）。
**决定（原则）**：
1. **借用即为替换做准备**：任何借来的组件（Orca 内核子系统、CodeGraph、Jev）只能通过 Axiom 定义的接口 / seam 进入（`DecisionEngine`、`CodeIntelligence`、attempt-launcher 所用的 `startLocalWorker` seam 等）；Axiom 侧代码不得依赖借用方的内部词汇（CodeGraph 的 node / edge 命名要映射成 Axiom 自己的 schema）；基线实现必须存在，缺了借用方照常运行（不变量 10 的精神推广到全部借用组件）。
2. **CodeGraph 先内置**：作为 `CodeIntelligence` 的第一个 provider 随 Axiom 打包（走 ripgrep `@vscode/ripgrep-universal` 按平台二进制随构建复制的先例）；条件与复审数据见 DEF-5；替换路径 = Axiom 自有的 tree-sitter 索引器实现同一接口 → 只读并行对照（不作为权威）→ 切换 → 移除依赖。
3. **Orca 按子系统替换，不整体重写**：顺序由产品需要决定（预期：orchestration 的 Run / Dispatch / 消息层 → provider adapters 与 agent sessions → worktree / git 服务 → 终端 / PTY / daemon → UI 壳与 RPC 框架）；每个子系统的替换 = 一次 Decision + 迁移 + 对照测试（新实现先在接口后面跑通既有测试，再切换，再删旧码）。**原位替换**：任何时刻每个子系统只有一个权威实现（不变量 6；不允许第二套 worktree / terminal / worker 生命周期或 Task / 消息存储）；在被替换前照常复用，AGENTS.md 的 "Execution Kernel Boundary" 不变。
4. **V1 范围不变**（D8）：V1 期间内核照常复用，不做子系统替换；若某个 Orca 子系统阻塞 V1，以单独 Decision 提前处理。
5. **上游同步截止点另行决定**（DEF-7）：替换越多，合并 upstream 修复越难；在 V1 出口前、或首个内核子系统替换提出时评估是否冻结上游同步（fork freeze），冻结前一次性合入所需的上游修复（安全、Electron / Node 升级、provider 适配）。
6. **署名与许可**：Orca 为 MIT；`NOTICE.md` 的衍生声明在最后一段 Orca 代码移除前都保留，每次子系统替换后更新通告范围；CodeGraph（MIT）内置时加入通告。
7. **范围**：本条针对 Orca 与 CodeGraph 的代码；Electron、node-pty、SQLite、tree-sitter 等通用开源库不是 Orca 或 CodeGraph 的代码，不在本条范围（是否替换由各自的 Decision 决定）。
**理由**：产品价值在 Control Plane，内核只回答"在哪里、以什么进程执行"；借用让 V1 更快到达可验证闭环，接口化让替换成为可控的工程而不是一次重写。
**后果**：章程 §1 与架构 §4.5 各加一段长期方向（本次一并修改）；DEF-5 的方向定为"内置"；新增 DEF-6（AICU-Graph 借鉴项）与 DEF-7（替换路线图与上游同步截止点）；此后每个 brief 里引入借用组件时必须指明接口与基线。
**取代规则**：每个子系统的替换由各自的 Decision 记录；本条原则只由 Henry 修订。

## D56 · 上游同步策略：只摘取安全、平台（Electron / Node 升级）与 provider 适配修复 — ACCEPTED（Henry 2026-10-17）

**背景**：D55 把上游同步截止点留给 DEF-7。2026-10-17 首次只读初筛（`git fetch --no-tags upstream main`）：fork 点 `3eb1adec2`（2026-09-26）之后 stablyai/orca 已有 **2,965** 个提交（三周，约 140 个 / 天；fix 1,229、test 323、feat 322、refactor 195、perf 110），upstream 头 `ce2d60834c`（2026-10-17）；双方都改过的文件 1,017 个；Electron 43.7.0 → 43.7.8，Node engines 仍为 24。整体合并已不现实。
**决定**（Henry）：V1 期间只从上游摘取三类修复——**安全**（漏洞、凭据 / 权限、用户配置完整性）、**平台**（Electron / Node 升级、原生模块与 OS 兼容修复）、**provider 适配**（Axiom 实际使用的 provider 的启动 / 信任 / hooks / 就绪修复）；新功能、新增 provider、UI、重构、mobile / cloud / telemetry / marketplace、上游自身 CI 一律不摘。是否在 V1 出口冻结上游同步仍留在 DEF-7。
**流程**：
1. **初筛**：每周一次，另在出现安全公告或 provider CLI 行为变化时临时一次；从上次同步点起按路径（`package.json` 的 Electron / Node 行、`src/shared/tui-agent-config.ts`、`agent-trust*`、`src/main/agent-hooks/`、原生模块配置）与提交标题关键词做第一轮过滤，验证者逐条确认归类；upstream 只 `fetch --no-tags`，从不 push。
2. **应用**：每批一个 `UPSTREAM-n` Task 走 A-lite 流水线；Worker 用 `git cherry-pick -x` 保留来源，冲突按 M0 品牌映射解决，上游重构导致无法干净 cherry-pick 时做最小语义移植；**依赖变更**（`package.json` / `pnpm-lock.yaml`、Electron 升级）不在 Codex 沙盒执行，由验证者经宿主 launcher 安装后提交锁文件；D55 之后已被 Axiom 取代的子系统，上游修复只做语义移植或记 N/A。
3. **验证**：完整门禁 + 全量 suite + M0 网络隔离检查（vendor-egress 棘轮、`verify:egress-allowlist`、打包产物 egress 金丝雀——上游修复不得重新引入对原厂端点的请求）；provider 类修复加跑宿主 e2e（`mission-attempt-launch.spec.ts`）。
4. **记录**：`docs/decisions/UPSTREAM_SYNC.md` 记每批的上游范围、已应用 SHA 与对应 Axiom 提交、跳过项及类别、冲突与移植、验证日志，并推进同步点。
**理由**：上游节奏（约 140 提交 / 天）与 1,017 个重叠文件使整体合并不可行；安全与平台修复是 fork 最难独立获得的部分；provider 适配直接决定 Attempt 能否启动。
**后果**：DEF-7 去掉"上游同步策略"一项（保留冻结时点与替换路线图）；首批候选记在 `UPSTREAM_SYNC.md`（未应用，开发恢复后排期）。
**取代规则**：DEF-7 复审（V1 出口前）决定是否冻结；冻结时以新 Decision 取代本条。
**修订（2026-10-22，D72）**："整体合并已不现实"改为：V1 前做一次全量合并（D71 让 V1 UI 依赖上游正在重写的组件，越晚合并越贵），之后回到本条的只摘取规则。

**修订（2026-11-11，UPSTREAM-4；Henry："我倾向于第一个"）**：UPSTREAM-4 除 provider 适配（`71404c99be`）与安全（`0ded87821d` 的 `src/shared` 一半）外，另取两项不在三类之内的内核可靠性修复——`f0e7eaa070`（SQLite 已自己结束事务时回滚掩盖真错误；Axiom 的写事务都走这条路）与 `220347cae0`（发布 pid 文件时崩溃留下的空记录让守护进程再也起不来）——作为本批的例外：两者都落在"崩溃后还能接着跑"这条 V1 路径上，上游都带测试。以后同类修复逐项报 Henry，不当作第四类。另记：10-23 之后的每周初筛停了三周（验证者的疏漏），11-11 恢复，范围 `41661e3312..f6b86ecf62`，分诊见 `UPSTREAM_SYNC.md`；依赖与补丁类的安全 / 平台项（Electron 43.8.6 等）排为 UPSTREAM-4b，由验证者在宿主上做。

## D57 · Worker 认证矩阵：身体（harness）× 大脑（model）× 接入方式（endpoint profile），只有登记的组合才能承担 Attempt — ACCEPTED（Henry 2026-10-17）

**背景**：2026-10-17 架构对齐（"Axiom 是办公室、agent 是员工、模型是大脑、skills 是经验"）时厘清：Codex CLI、Claude Code、Antigravity、OpenCode、CodeBuddy 等是 agent harness（身体与工作方式），不是模型。Orca 支持三四十种 harness 是它作为多 agent 终端的卖点（上游三周 2,965 个提交里有 332 个与 provider 适配有关）。M2-03 的选择规则是"已安装即候选"（A 级 = 结构化会话的 `claude` / `codex`，其余 TuiAgent 为 B 级），因此 Henry 的 Mac 上从未验证过 `axiom attempt` 协议的 `continue` 也会成为 B 级候选；D53 的退休名单只覆盖了 gemini 这一个特例。Orca 现有启动目录（`worker-launch-preferences`）：`claude` 接受任意模型名（如 `aws-bedrock-opus-5`），`antigravity` 接受账号范围的模型名，`opencode` 2 的 TUI 不接受 `--model`。
**决定**：
1. **三分**：Worker 的执行身份 = `provider`（harness）× `model`（模型，或 `harness-default` = 由 harness 自己的配置决定）× `endpointProfile`（接入方式：`subscription` = 用户在 harness 中已登录的订阅或已自行配置的凭据；以后可有 `api-key:<vendor>`、`gateway:<name>`、`local:<runtime>`）。AgentSpec 新增 `endpointProfile`（V1 只取 `subscription`）；凭据只以引用出现，绝不写入 AgentSpec 或 ContextPackage（两者内容寻址并存档）。
2. **认证矩阵（允许清单）**：AgentFactory 只在矩阵登记的组合中选择；已安装但未登记的 harness 记过滤原因 `not_certified`（新增；过滤顺序 `not_installed → not_certified → disallowed → tier_too_low`）。每条登记：provider、模型选择方式（启动参数 / harness 默认）、endpointProfile、可承担的角色（planner / worker）与最高风险等级、状态（`provisional` = 由 Decision 列入、证据待补；`certified` = 附宿主协议一致性 e2e 证据：收到 preamble → `axiom attempt inform` → 产出候选 → `axiom attempt submit` 合法报告）、认证时的 harness 版本。
3. **V1 初始矩阵**（均为 `provisional`；M2-07 合入后补认证证据；V1 出口前所有用到的组合必须为 `certified`）：Claude Code + Claude（启动参数选模型；A 级：planner 与全部风险等级）；Codex + GPT（同上，A 级）；Antigravity + Gemini（启动参数选模型；B 级：worker，低 / 中风险）；OpenCode + harness 默认模型（B 级：worker，仅低风险——它的大脑由用户在 OpenCode 中的配置决定，Axiom 看不见）。其余 harness（含 `gemini`、`continue`、`codebuddy`）登记前不承担 Attempt。
4. **路由**：RulesEngine 只在矩阵组合的闭集上排序（Mission 的 `preferredProviders` / `disallowedProviders` 照旧生效）；NEEDS_FIX 后的新 Attempt 沿 `selection.ranked` 升级到更强组合；按历史通过率与成本学习排序属 V1 之后（D8，经 DecisionEngine）。独立验证（M3）对所有组合一视同仁，便宜组合做砸了由验证拦截，不因组合而放宽。
5. **延期（DEF-8）**：Axiom 自管的非订阅接入方式（API key / 网关 / 本地 runtime：复用 Orca `src/main/host/electron-secret-store.ts`、按 Attempt 注入环境变量、凭据范围扩大需 Approval）；用户在产品内对新组合运行一致性测试完成本机认证；`opencode` 等不可启动选模型的 harness 经 worktree 级配置按 Attempt 选模型（与 DEF-4 同一物化机制，物化文件必须排除在 Candidate 快照之外）；harness 版本变化后的复验规则。M2 的固定约定"V1 不新增 API key 存储"不变。
6. **与 D53 的关系**：Gemini CLI 停服与 Antigravity 接替的事实、文档示例名改动保留；退休名单机制由本条取代（gemini 不在矩阵即不可用）。M2-06c 改为实现本条的 V1 子集，恢复开发时重写 brief。
**理由**：自治系统只应把真实工作交给验证过能遵守协议的组合；允许清单比退休名单安全（上游每周都在新增 provider，denylist 永远追不上）；三分让"同一身体换大脑""同一大脑换接入方式"都成为显式、可审计的选择，也为 D55 的自有 harness 留好接口。
**后果**：`ProviderFilterReason` 改为 `not_installed | not_certified | disallowed | tier_too_low`（术语表 §4.13 随 M2-06c 更新）；`selection.filtered` 只需列出已安装未登记的 harness 与登记未安装的组合，顺带解决 M2-11 记录的 `not_installed` 膨胀；D56 上游初筛的"provider 适配"范围收窄为矩阵内的 harness。
**取代规则**：矩阵条目的增删以本条下的修订行记录；DEF-8 复审时的 Decision 决定非订阅接入方式与本机认证。

**修订（2026-10-21，验证者，M3-00 宿主证据）**：`codex`（`gpt-6-astra`，`subscription`）组合在 D58 的通道 B 上取得 Planner 角色的真实认证证据——`.axiom-work/verifications/M3-00-f3.md` 第 4 节（`PLAN_REVIEW`，`planrev_916dfdd2a12d`，13.5 min）；状态 provisional → certified（Planner，通道 B）；Worker 角色随 M3-08 的 smoke 补证。
**修订（验证者 2026-10-20）**：`codex` 组合的宿主认证 smoke（`.axiom-work/verifications/M2-09-smoke-codex.md`）未能产出 Planner 提案：Codex 0.163.0 在 TUI 通道对每个 linked worktree 弹 Folder access 同意屏，预信任写入不生效；认证证据等 D58 决定通道后再补，矩阵条目与 `certified-providers.ts` 不变。

**修订（2026-10-24，Henry："同意"；同日补充："v1这边还是保持原样，别的模型和harness，做worker就可以了……v1可能就我在使用，不会开放给别的，我觉得可能在v3之后再做适配会比较好"）**：V1 矩阵按新底子扩充，新增条目都是 `provisional`、只做 Worker，在 `src/main/axiom/agent-factory/certified-providers.ts` 登记：已有结构化通道（ACP / Pi RPC）的 `opencode2`（OpenCode 2 beta）、`omp`（OMP）、`pi`（Pi）由 harness 默认模型、只接低风险；`grok`（xAI Grok CLI）按启动参数选模型、最高中风险；ACP 官方名录里的 `codebuddy`（CodeBuddy Code）、`kimi`（Kimi CLI）、`qwen-code`（Qwen Code）给 Orca 现有的通用 ACP 适配补三条启动配置后加入，最高中风险（上游 `31fe3c7481` 仍只有 grok / opencode / opencode2 / omp / antigravity 五条，三条配置由 Axiom 新增）。`claude-agent-teams`（Claude Code Agent Teams）不承担 Mission 角色：主 Claude 自行拉起、指挥队友，违反"Worker 不直接生成 Worker"；Mission 的并行由 Control Plane 调度普通 `claude`。Trae CLI、ZCode（智谱）、DeepSeek Harness（`dsh`）没有原生 ACP（ZCode 只有第三方桥接 `zcode-acp`，`dsh` 只有 Web UI），V1 只用于手动工作区，登记 DEF-27。三条 ACP 启动配置与矩阵内全部结构化 harness 的协议一致性测试随 M3-08（Mission Attempt 接上结构化通道）实施。V1 只供 Henry 自用、不对外开放：Planner 与高风险 Task 仍只给 `claude` / `codex`；为其他 harness 或第三方模型开放 Planner / 高风险的适配——"A 级"从写死的 `claude` / `codex` 改为"结构化通道上已认证、由启动参数指定模型"的组合，高风险认证门槛，识别 Claude Code / Codex 背后接的第三方接口（如 `ANTHROPIC_BASE_URL` 指向 GLM、Codex `model_provider`）并单独记账，给外部测试者的单命令一致性检查，"不依赖 Claude / Codex"的出口条件——延到 V3 之后，登记 DEF-28。V1 出口仍要求用到的组合为 `certified`（第 3 条不变）。

**修订（2026-10-25，已批准：Henry "按建议"，`claude/fix-plan-v1.md` ④⑤）**：① 2026-10-21 修订行的"codex provisional → certified（Planner，通道 B）"不生效——那份证据在 bypass 姿态下取得（D63 原决定 2），`certified-providers.ts` 也一直是 `provisional`；codex 在 M3-08 以 sandboxed 姿态取得 Worker 证据后再改 `certified`（D63 当前全文第 7 条），M3-00-f3 的 Planner 证据保留为历史。② **第三种真实 provider = Antigravity**（D52 修订已把它定为 V1 的第三种）：走 Orca 现成的 TUI 通道（TUI 配置里已有 `preflightTrust: 'antigravity'` 与多行粘贴的等待参数），不等 ACP；新任务 M3-08b 先做半天时间盒探测——目录信任非交互通过、preamble 送达、`axiom attempt submit` 被宿主认出身份、权限设置能映射为"只改 worktree + 只放行 `axiom attempt` 与测试命令"、走完 `RUNNING → SUBMITTED → VERIFIED`；任一项不过换 OpenCode，同一清单；通过后改 `certified`（Worker，≤ medium）并记证据。③ 新 policy 开关 `routing.requireCertified`（V1 验收运行时打开，provisional 组合按 `not_certified` 过滤）。④ 没有 OS 级沙盒的 harness，`maxRisk` 不超过 medium，且不能接 `repositoryTrust: third_party` 的仓库。DEF-20 ⑪ 由此关闭。

**修订（2026-10-25，D82）**：V1 的真实 provider 为 Codex 与 Claude Code，两者都能担任 Planner（结构化对话通道、只读）与 Worker（无界面运行器），每个 Mission 可交叉搭配（M3-08 / M3-08b）；Antigravity 在 V1 之后第一个接入（DEF-37）。

**修订（2026-10-26，验证者，M3-08 真实冒烟；D63 当前全文第 7 条）**：`codex`（`launch-arg`，`subscription`）组合在 sandboxed 姿态（`codex exec --json -s workspace-write`、`sandbox_workspace_write.network_access=false`、`approval_policy=never`、`features.hooks=false`、D83 账号目录、`launch_mismatch` 空）下取得 Worker 证据 `RUNNING → SUBMITTED → VERIFIED`（独立验证 PASS：`pnpm install` + `pnpm run verify:full`；diff 门 0 越界 / 0 密钥 / 0 篡改），并在结构化通道上从同一账号目录取得 Planner 证据（`PLAN_REVIEW`，12 Task / 22 边，77 s）；记录 `.axiom-work/verifications/M3-08-smoke-real-codex.md`。状态 provisional → **certified**（Planner + Worker），`certified-providers.ts` 同步（`evidence` 指向该记录）。M3-00-f3 的 Planner 证据保留为历史；`claude` 的证据随 M3-08b。

**修订（2026-10-26，harness 版本与更新检查；Henry 2026-10-26："你这个我同意"）**：① 认证证据绑定 harness 版本（执行组合里的 `harnessVersion`，codex 现为 `codex-cli 0.163.0`）；装的版本与认证时的版本不一致时，该组合标"需要复验"（doctor / harness 页可见），重新跑一次协议一致性 smoke 才恢复 certified（DEF-8 的复验规则；V1 由验证者跑宿主 smoke，产品内的"重新认证"按钮随 DEF-8）。② Codex 自己的启动更新检查（`check_for_update_on_startup`，只查版本号、不升级）在 Axiom 布置的账号目录与无界面 Worker 里关闭（M3-08d；D83 ⑥：Attempt 期间只连 OpenAI 的域），用户自己的 `~/.codex` 不动、终端里的提示照旧。③ 新版本的发现与升级由 Axiom 自己负责：harness 页 / `axiom doctor` 显示当前版本与认证版本，"检查更新"由用户点击后才问包管理器（Homebrew 装的 `brew outdated codex`，npm 装的 `npm view @openai/codex version`），结果给出升级命令；升级由用户执行（V2 可做一键升级 + Approval）；定时提醒以后作为默认关的开关加入。出站口径见 D37 修订行。

**修订（2026-10-29，验证者，真实 Claude 冒烟 + M3-08h 复跑）**：`claude`（`launch-arg`，`subscription`）组合在 sandboxed / 启动隔离姿态下取得两种角色的证据——Worker（2026-10-28：无界面 `-p`、`acceptEdits`、`--permission-prompts none`、空设置源、内联策略层、严格 MCP、账号目录经 `CLAUDE_CONFIG_DIR` + 钥匙串凭据，T01 `RUNNING → SUBMITTED → VERIFIED`，独立验证 PASS）与 Planner（2026-10-29，M3-08h 合入后：结构化通道经 Axiom MCP 工具 `plan_propose` 提案，record / enforce 两遍都到 `PLAN_REVIEW`，journal 里有 `mcp__axiom__plan_propose` 的调用与服务器返回的 `{ok:true,…}`，`mcp__axiom__plan_propose` 从未被 Claude 的权限匹配器拒绝；enforce 下代理零记录），记录 `.axiom-work/verifications/M3-08-smoke-real-claude.md`。状态 provisional → **certified**（Planner + Worker），`certified-providers.ts` 同步（`evidence` 指向该记录，`launchBaseline.harnessVersion` 2.1.309 → **2.1.312**，skills 不变；隔离探测覆盖两个版本）。已知残余：Claude 沙盒里 Corepack `EPERM`（Worker 跑不了 `pnpm`，M3-04b 的 preamble 说明）；record 模式下一条被拒的 Datadog 日志入口尝试（`claudeDefaults`，DEF-46）；对账 tick 在宽限停止之后再补一条 `planner.stopped{already_released}`（审计噪音，M3-10）。

**修订（2026-10-27，M3-08b brief 定稿时，验证者）**：③ 的 `routing.requireCertified` 默认 `false`（V1 验收运行时打开），打开后 `status !== 'certified'` 的组合按 `not_certified` 过滤（同一个过滤槽位）；`claude` 组合在 M3-08b 合入后仍为 `provisional`，由验证者的真实 Claude 冒烟（两种角色、出站录制、`launch_mismatch` 为空）转为 certified；④ 对 Claude 的解释：Worker 必须在 Claude 自己的 OS 沙盒里跑（`failIfUnavailable`，起不来就启动失败），所以 `maxRisk: high` 成立；Planner 只读。

## D58 · Codex / Claude Attempt 的执行通道与 AgentSpec 权限映射（harness 登录、目录信任、沙盒 / 审批标志）— ACCEPTED（Henry 2026-10-20：B 首选，A 后备）

**背景**：M2-09 合入后，验证者在宿主 e2e 骨架里用真实 Codex CLI 0.163.0 跑 Planner smoke（`.axiom-work/verifications/M2-09-smoke-codex.md`，11 次运行）。结论：当前 Attempt 走的是 Orca 的 **TUI 通道**（`startLocalWorker` → PTY 里启动 `codex`，就绪后粘贴 preamble），而 Codex 0.163.0 对每个 Axiom linked worktree 都弹出 **Folder access** 同意屏（"You're in a subdirectory of a Git project. Trusting will apply to the repository root: <主 checkout>"），Orca 的预信任写入（UPSTREAM-2 移植的 `[projects."<worktree realpath>"] trust_level = "trusted"`）在此版本不生效，给仓库根写 `trusted`（两种路径形式、真实 home 与托管镜像 home 都写）也不生效，`--dangerously-bypass-approvals-and-sandbox` 同样不跳过；Worker 启动在 `agent_readiness` 60 s 超时 → `launch_failed`。Orca 的 **structured（app-server）通道**（实验性设置）在本树里会话立即结束（`start_unknown` → `process_exited`，空 transcript），原因未查明。另外两件事一起浮出：Orca 对所有 harness 的默认启动参数是 yolo（`codex: --dangerously-bypass-approvals-and-sandbox`，`claude: --dangerously-skip-permissions`），而 Axiom 没有把 AgentSpec 的 `permissions`（Planner 是 `write = []`）映射到任何 harness 标志或 app-server 线程策略——"权限确定性执行"目前只靠事后门禁（干净工作树检查、M3 验证）；`axiom.mission.plan` 未登记为 long-poll 导致 CLI 30 s 断连（已作为 M2-09 attempt 4 修复，不在本条范围）。流水线本身一直用的 `codex exec -s workspace-write`（非交互）从不弹同意屏——这是第三条可选通道。

**待决定（任选其一或组合）**：
- **A · `codex exec` 通道**：每个 Attempt 一个非交互进程（`codex exec --json -s <按 AgentSpec> -a never`，preamble 作为 prompt；后续消息用 `codex exec resume <thread>`），Claude 对应 `claude -p --output-format stream-json --permission-mode <按 AgentSpec>`。没有 onboarding，沙盒 / 审批由 Axiom 按 AgentSpec 逐 Attempt 决定；代价：不复用 Orca 的 PTY worker 通道（状态 hook、终端 ask/answer、worker-read 终端源），需要 Axiom 自己的结构化执行适配器（与 D55 的"借用组件放在接口后"方向一致），`axiom attempt ask/answer` 改为通过 resume 投递。
- **B · Orca structured（app-server / Claude session）通道**：每线程 approval / sandbox 可编程、精确 transcript、不经 TUI；需先查明 F3（会话立即退出）并确认 app-server 层对目录信任的表现；该通道在 Orca 仍标注 experimental。
- **C · 保留 TUI 通道**：必须找到 Codex 0.163 的 consent 真正读取的位置（候选：内嵌 app-server 读到的配置、linked worktree 的键归一化、`config.toml` 之外的 consent 状态），并在启动前用 Codex 自己的机制（与 UPSTREAM-2 hook trust grant 同一个 app-server `ConfigBatchWrite` 通道）写入；同时把 AgentSpec.permissions 映射为 `-s / -a`（而不是 Orca 的 yolo 默认）。风险：Codex 每次改 onboarding 都可能再坏一次；信任仓库根会启用仓库内 `.codex/` 的项目配置、hooks、exec policy（prompt-injection 面）。
- **权限映射（任何通道都要）**：AgentSpec.permissions → harness 的沙盒 / 审批设置是确定性策略（Planner：只读 + 无审批；Worker：workspace-write + 无审批；网络按 policy），Orca 的 `agentDefaultArgs` 不再决定 Axiom Attempt 的权限。

**验证者建议**：目标 B（或 A 作为 B 的后备），先用一个小 Task 查明 F3；无论选哪条，权限映射单独成规则。M2-10（UI）不依赖本条；M2-11 的出口 smoke（真实 Codex 跑 1 个 Task）与 D57 的 `codex` / `claude` 认证证据都依赖本条。

**理由**：自治系统不能依赖人在终端里点"Trust"；harness 的交互式 onboarding 不受 Axiom 控制，而权限必须由 Control Plane 按 AgentSpec 确定（章程不变量 7）。

**后果**：D57 的 `codex` 组合继续 `provisional`；`certified-providers.ts` 不动。接受后新增 M2 内或 M3 前的 Task（通道实现 + 权限映射 + e2e），UPSTREAM-2 的 Codex 预信任移植保留但不再作为依赖。

**取代规则**：由接受本条的修订行指定通道与映射；D57 认证证据的形式随之更新。

**接受（Henry 2026-10-20）**：选 **B（Orca structured / app-server 通道）为首选，A（`codex exec` 非交互通道）为后备**；C 不采用。理由（验证者按 M2-11 / M2-12 的发现重排）：TUI 通道的每个事实都靠推断（就绪靠标题、退出靠前台进程名证明、权限靠 Orca 的 yolo 默认参数、目录信任靠随版本变化的同意屏），B 与 A 都是协议化的——线程 / 进程启动即带 `cwd`、沙盒、审批策略，没有 onboarding，AgentSpec.permissions 可一一映射，transcript 是事件流（也是 D60 Supervisor 的有界输入）；B 已接在 Orca 的 dispatch / worker_dispatches 生命周期上（liveness、transcript、ask/answer 走 journal），不造第二套 worker lifecycle；A 的可靠性由流水线自身几十次 `codex exec -s workspace-write` 证明，作为 B 查不通时的保底（需要 `startLocalWorker` 的 exec 模式 seam + Axiom 的事件解析）。**后续**：M3 之前排一个时间盒 1 天的 Task 查明 F3（真实 codex 在 e2e 骨架里走 structured 通道，抓 app-server stderr / journal）；查通 → 实现 B，查不通 → 实现 A；两条路共用同一规则：**AgentSpec.permissions → harness 沙盒 / 审批标志由 Control Plane 决定（Planner 只读 + 无审批；Worker workspace-write + 无审批；网络按 policy），Orca 的 `agentDefaultArgs` 不再决定 Axiom Attempt 的权限**；D57 的 `codex` / `claude` 认证证据改为在所选通道上采集。UPSTREAM-2 的 Codex 预信任移植保留但不再作为依赖。

**修订（2026-10-20，Henry 同意登记）**：D63 评估时把 **A′ = ACP（Agent Client Protocol，stdio JSON-RPC）** 列为与 B / A 并列的备选（Ekko Studio 已用它统一 Qwen / Kimi / CodeBuddy / Qoder / Copilot；Claude Code / Codex 经 Zed 维护的适配器）；F3 的首个假设为 Codex ≥0.157 的 managed-daemon 托管与 Orca stdio 拉起方式不匹配（open-cross-session 实测）。来源：`claude/external-projects-review-v1.md` §5 §6。

**修订（2026-10-25，D82）**：Planner 走结构化对话通道（B，只读）；Worker 走无界面一次性运行（A：`codex exec --json` / `claude -p --output-format stream-json`），进程退出时由宿主快照候选并代为提交；TUI 通道与现有 `axiom attempt` 提交路径保留为后备。

## D59 · TUI 通道 Attempt 的 agent 退出证据：由执行宿主的进程表证明"spawned shell 独占 PTY 前台"，Recovery 据此折叠为 `exited` — ACCEPTED（验证者 2026-10-20，M2-11 出口 e2e 的发现；在已批准架构内的 MINOR_ADJUSTMENT，Henry 可否决）

**背景**：M2-11 的出口 e2e（`tests/e2e/mission-exit-m2.spec.ts`，`axiom/attempt/M2-11/1` + 验证者诊断分支 `axiom/verify-diag/M2-11`，日志 `.axiom-work/logs/chain-20261020-075835.log`）让 D49 provider 的一个 Worker 在 `ACK` 后以 137 退出。120 s 后 Task 仍 `RUNNING`、Attempt `liveness = live`、内核 worker `ready`：Orca 的 PTY 在交互式 shell 里启动 agent，agent 退出后 shell 回到提示符、PTY 仍 `connected`；内核只在 **PTY** 退出时 fail dispatch（`failActiveDispatchOnExit`），`inspectWorkerTerminal` 把 connected PTY 折叠为 `live`。在 Orca 里这由 coordinator LLM 读终端判断；Axiom 没有 coordinator LLM，Task 会一直 RUNNING 到 `maxRuntimeMinutes`（默认 45 分钟）才按运行时预算停止——crash → retry 这半个出口准则 4 实际并未成立。同一轮还发现：内核先 fail dispatch 时（`failActiveDispatchOnExit` 先于 reconcile），Recovery 规则 b 结算 Task 但不写 `attempt.failed`；启动时 `recover()` 只在 readiness 实际移动 Task 时触发调度，已经 READY 的 Task 可能等不到一轮。

**决定**：
1. **agent 退出证据（规则 c′）**：Recovery 每个 tick 对 `live`、exact、PTY 通道（`terminal !== null`）、内核 `ready` 的 Attempt 多做一次**执行宿主**询问——新增 `OrcaRuntimeService.confirmTerminalShellForeground(handle)`（进程内、非 RPC，直通 daemon 既有的 `confirmShellForeground`：进程表证明 spawned shell 在 PTY 前台、无 stopped 子进程；Windows 为 shell 独占 job）。答 `true` 即折叠为 `exited`，走既有规则 c：`failDispatch(workerProcessExited, process_exited)`、`attempt.failed{reason: process_exited, evidence: shell_foreground}`、NEEDS_FIX → READY/BLOCKED；Planner 同样（`planner.attempt_failed{no_proposal, evidence}`）。`starting / start_unknown / stopping / stop_unknown`、structured 会话、SSH 适配器（答 `false`）一律不适用；不缓存、不计数、不用 title / hook / agent-status 推断。
2. **规则 b 的审计**：内核先 fail 的 dispatch，在结算同事务写 `attempt.failed{reason: kernel_failed, lastError}`，幂等。
3. **启动调度**：`startAxiomControlPlane` 在 recover 后对每个 `EXECUTING` 且 Run 绑定完好的 Mission 触发一轮 `resume` 调度（合并、无 READY 时不留审计）。
4. 验证词汇 `live / unverifiable / exited`、`inspectWorkerTerminal`、`foldAttemptLiveness`、`axiom.attempt.show/list`、fleet 投影都不变：`attempt show` 在 agent 退出后最多一个 reconcile 间隔内仍可报 `live`，Recovery 是把它变成 `FAILED` 的唯一权威。

**备选**：(a) 让 Axiom 的 Worker shell 在 agent 退出后自行退出（`exec` 或 `; exit`）——改内核 PTY 启动投递，跨平台（Windows shell、WSL、SSH）风险高，且 Worker 终端的退出痕迹随之消失；(b) 订阅 shell integration 的 `command-finished` 事实——即时但依赖 shell integration 存在且重启后不可重建；(c) 用 Orca 的 `agent-exited` / title / foreground-agent 推断——对 fixture provider 不成立（title 不变、进程名非 agent），且章程明言不以 agent activity 推断死亡。(b) 可作为 c′ 的"立即触发"补充，记入 DEFERRED 复审。

**理由**：执行宿主拥有执行真相（不变量 9）；进程表前台证明是宿主事实而非模型 / 标题推断；改动局限在 Control Plane 的恢复边界 + 一个附加访问器，不碰 RPC、schema、内核表与生命周期枚举，上游同步面最小。

**后果**：M2-12（本条实现 + 单元测试 + 文档）；M2-11 attempt 2 在其上重跑出口 e2e；检测延迟 = reconcile 间隔（60 s），记为已知限制；`control-plane.md` §4 规则表加 c′、规则 b 审计、§8 审计词汇与启动段落；`orca-mapping.md` 加访问器行。

**取代规则**：若 D58 选 A（`codex exec` 非交互通道），进程退出即 PTY/子进程退出，规则 c′ 对该通道自然不触发但保留；"立即触发"若实现，以本条修订行记录。

**修订（验证者 2026-10-20，M2-12 attempt 2）**：证明来源更正——daemon 托管 PTY 上 controller 的 `confirmShellForeground` 回答的是恢复屏障（dead-TUI 恢复）里已结算的 owner，只在 alternate-screen 命令的 OSC 133;D 之后才为 `shell`，不是新鲜的进程表证明（宿主上对已退出 agent 的回答为 `false`，1–2 ms）。规则 c′ 的证明改为：执行宿主的**新鲜前台进程名**（controller `confirmForegroundProcess`，缺失时 `getForegroundProcess`；daemon 侧为 tracker 的新鲜进程表解析，node-pty 前台名兜底）经 `isShellProcess` 判定为 shell（`-zsh` 等登录壳名归一化）。宿主证据：`.axiom-work/verifications/M2-12-1.md`（出口 e2e 1 passed）。另记：访问器位于 `@ts-nocheck` 的 runtime 链文件（与 `inspectTerminalProcessIncarnationLiveness` 同处），是 D12 的有界例外——仅一个完全标注类型的进程内转发方法，恢复决策仍在强类型 Control Plane 模块内。

## D60 · Attempt Supervisor：Worker 输出的有界分类由 DecisionEngine（Jev 优先）给出，V1 只授权"建议 + 升级给人" — ACCEPTED（Henry 2026-10-20）

**背景**：Axiom 没有 Orca 那种读终端、决定下一步的 coordinator LLM，这是章程的选择（LLM 只提议，Control Plane 校验 / 授权 / 持久化；禁止拥有持久状态的单体 Master Agent）。M2-11 / M2-12 证明"Worker 生死"这类事实可以用执行宿主的确定性证据判断（PTY liveness、shell 前台证明、`agentWait`、运行时预算），Replanner / Reviewer 等生成式判断走 Planner 同款"模型提议 → schema 校验 → policy → 持久化"通道。剩下只有模型能做的，是**读一段 Worker 输出后做有边界的分类**：在推进 / 空转循环 / 在等人回答 / 做完没提交 / 已崩溃——这是 Orca coordinator 最有价值的那部分，也是 DecisionEngine 的典型用法（事件路由、风险分类）。Henry 2026-10-20 问"是否需要 coordinator LLM、Jev 能否胜任"，结论见本条。

**决定**：
1. 新增 **Attempt Supervisor** 角色（Control Plane 的周期性步骤，非 Agent、非会话）：对每个 RUNNING Attempt 周期性读取**有界** state（Worker 输出尾部、内核 worker 状态、最近输出时间、`agentWait`、ledger / 消息事实），经 `DecisionEngine` 得到一个 Choice（`progressing | looping | waiting_for_human | done_unsubmitted | crashed | unknown`）与若干 Noul（"输出中有向人提问""有破坏性操作迹象"）及置信度；state、问题集与答案原样存为证据（Artifact kind=evidence，related=[Task, Attempt]）。
2. **Jev 是首选实现**（类型化答案 + 概率，不生成文字，快、便宜、可校准）；规则基线永远存在（如"N 分钟无输出且 shell 空闲 → stuck"）；置信度低或 Jev 不可用时按既有 DecisionEngine 接口回退到规则或 frontier 模型；Jev 不得成为核心状态机的必需依赖（章程）。
3. **V1 授权范围**：Supervisor 的输出只是建议——写审计 `attempt.supervised{classification, confidence, evidence}`，`waiting_for_human` / 低置信度 / `looping` 升级为人可见的待决项（M2-10 的待处理项面板）；**不**授权自动停止、自动 NEEDS_FIX、自动重规划。扩大授权（例如高置信 `crashed` 直接走规则 c 的结算）需要在 Axiom 自己的 Worker 输出上完成校准评估后以修订行记录。
4. 不碰的边界：依赖 readiness、权限 / 文件范围、必需测试、Approval、Integration 顺序、破坏性操作策略——任何置信度都不能越过。

**备选**：(a) 引入一个 coordinator LLM 会话读终端并直接指挥——违反不变量 1 / 6，不可重启、不可审计；(b) 全部用 frontier 模型做分类——贵、慢、无概率校准，且仍需同一套策略边界；(c) 不做 Supervisor，只靠确定性事实——"空转循环 / 在等人"这类情形没有宿主事实可用。

**理由**：按输出形态分工——确定性 Control Plane 负责执行与状态，Jev 负责判断，frontier 模型负责提议；三者接口分明，比一个 coordinator 会话更稳、更便宜、可重启。

**后果**：M3 计划新增 Task（Supervisor 周期 + DecisionEngine 问题集 + 规则基线 + 审计 / 待决项 + 校准评估脚手架）；M2-10 的待处理项面板增加 Supervisor 升级项；D58 选定的通道（B / A）提供事件流作为 Supervisor 的输入。

**取代规则**：授权范围的任何扩大以本条修订行记录，并附校准评估结果。


**修订（2026-10-25，已批准：Henry "按建议"，文档对齐，`claude/fix-plan-v1.md` ⑥）**：本条（2026-10-20 批准）晚于 D8，V1 因此含一个可选、只给建议的 Jev 适配器（M3-07）；章程 §9 / §12 与 ARCHITECTURE §4.3 / §16.4 / §19 / §20 按此改写：RulesEngine 基线必备；Jev 走 BYOK，密钥存 Orca secret store、只回 `hasApiKey`、只在 Control Plane 调用——这是 V1 唯一新增的密钥存储（D57 第 5 条"V1 不新增 API key 存储"指 provider 凭据，不变）；学习型用法（按历史表现训练、自动改路由）在 V2。V1 的 12 条成功标准都不依赖 Jev，时间紧时 M3-07 是第一个可以挪出 V1 的任务，届时出口 8 只要求 RulesEngine 基线。

**修订（2026-10-25，D82）**：M3-06 的 Supervisor 只用规则交付；M3-07（Jev 适配器）移出 V1。Jev 的第一个产品用途（失败归因）在 V1 之后，先在开发流程里攒标签、做校准（DEF-38）；M3 出口 8 改为规则基线。

**修订（2026-10-26，路线复审 A；Henry 2026-10-26："同意你的建议，ABC可以按照你的建议修正"）**：第 3 条的"不授权自动动作"只针对 DecisionEngine / LLM 的分类。确定性规则（Attempt 超过 `maxRuntimeMinutes`、token 用量超过预算、进程存活但连续 N 分钟无输出）由 policy 授权自动结算：停止 Worker 进程（经 Orca worker release）、按 D68 修订行的类别结算、在 Task 的重试策略内重试，用完 → `BLOCKED` 交人；每次自动动作审计 `attempt.supervised{rule, evidence}` 与结算事件，写明触发的规则与阈值。LLM / Jev 分类仍只给建议（V1.5 之后再议）。M3-06 brief 按此写。

**修订（2026-11-09，D88；Henry："3的三处修改也批准"）**：2026-10-26 修订行授权的三条确定性规则，默认档按阈值的出处定——人设的上限（`maxRuntimeMinutes`、设了的 token 预算）`auto`；系统猜的停滞阈值先 `observe`，观察期由 Control Plane 自动对账成证据表、达到门槛时提议升档（人批准，DEF-35），停滞的第一档自动动作是待处理项、再下一档才是停。自动停止之前先保全工作树，后继从快照接着做。LLM / Jev 分类仍只给建议。M3-06-3 的 brief 按此写。

## D61 · M2 出口：Planning 与 Agent Factory 里程碑按六条出口准则关闭，D52 关闭 — ACCEPTED（Henry 2026-10-20："先把手上需要开发的做完"，验证者 2026-10-20 提议）

**背景**：D52 把 M2 分解为 11 个 Task；实际执行 13 个 Task + 2 个上游同步（`docs/plans/M2.md`）：M2-00 … M2-05、M2-06a / 06b / 06c（D57）、M2-07、M2-08、UPSTREAM-1 / UPSTREAM-2（D56）、M2-09（+ 3 个 fix-up attempt）、M2-10、**M2-12（D59，由 M2-11 出口 e2e 发现）**、M2-11（2 个 attempt）。merge 清单：`0b4a67ced3`（M2-00）→ `669dd990f4`（M2-01）→ `a61072502a`（M2-02）→ `9c493465cb`（M2-03）→ `ab9d8e62fd`（M2-04）→ `f0ca598f4c`（M2-05）→ `e306ee73a5`（M2-06a）→ `ece8a4e1e6`（M2-06b）→ `8fb8d6d24f`（UPSTREAM-1）→ `30eaed93c7`（M2-06c）→ `b3d0c6edd9`（M2-07）→ `e0f92f3276`（M2-08）→ `5e1df6f29d`（UPSTREAM-2）→ `1c67a2c1e9` / `d50795c06e` / `1d8029764a`（M2-09）→ `d29f0aa316`（M2-10）→ `bc177584cd` / `814ddc8d9b`（M2-12）→ `06a502151c`（M2-11）。验证记录在 `.axiom-work/verifications/M2-*.md`、`UPSTREAM-*.md`；证据文档 `docs/review-evidence/axiom-m2/M2-exit-e2e.md`。

**六条出口准则的证据**：
1. **Planner → 3 个并行 Attempt → 3 个 SUBMITTED + Candidate + `verification_runs(QUEUED)`**：`tests/e2e/mission-exit-m2.spec.ts` 宿主 1 passed（`chain-20261020-181715.log`，`[M2-exit] tasks 12 / edges 20 / parallelRunning 3 / submitted 3 / candidates 3 / queuedVerificationRuns 3`）；`mission-plan.spec.ts`（Planner 提案 → PLAN_REVIEW → 释放）、`mission-attempt-launch.spec.ts`、`mission-attempt-submit.spec.ts` 同轮通过。
2. **四类非法 Submission 拒绝、库快照逐字节不变**：forged `dispatch_capability_invalid`、duplicate `duplicate: true`（既有行回放，零新增）、stale `inactive_dispatch`（inactive 栅栏先于 `stale_dispatch`）、mismatched `dispatch_capability_invalid`（hash 校验先于 `task_dispatch_mismatch`）；`snapshotsIdentical: true`（`attempt_bindings / task_stages / candidates / submissions / verification_runs / dispatch_contexts / worker_dispatches` + fixture refs；仅 `audit_events` / `mutation_receipts` 可增长）。
3. **三种 provider**：确定性 D49 provider ✓（上列 spec）；真实 provider 的认证证据**未取得**——Codex 0.163.0 TUI 通道的 Folder access 同意屏（`M2-09-smoke-codex.md`，11 次运行）→ D58 已由 Henry 接受（B structured / app-server 首选、A `codex exec` 后备），证据改在所选通道采集（M3 前置项：F3 诊断 Task）。本条**部分满足**，缺口已有 Decision 与 Task。
4. **重启 / unverifiable / exited**：重启不重复启动、身份保持——`mission-attempt-launch.spec.ts`（`restartLiveness: live ×3`）；unverifiable 容忍 + 证据 Artifact + 内核 abandon——`attempt-reconciliation.test.ts` / `attempt-restart.test.ts`（M2-08）；**exited → FAILED → retry**——出口 e2e 的 crash 步（D59 规则 c′：宿主新鲜前台进程名为 shell → `attempt.failed{process_exited, evidence: shell_foreground}` → NEEDS_FIX → READY → seq 2 → SUBMITTED，`failedSequence 54 → retryStartedSequence 60`）；内核先 fail 的 `attempt.failed{kernel_failed}` 与启动 `resume` 轮次由 M2-12 单测固定。
5. **§4b 拦截测试**：`src/main/axiom/admission/*.test.ts`（M1-07 四组 + M2-06a 拦截点：workerStop / Abandon / Release / Retain / TerminalUserInput、ask / reply、群发、federation）与 `src/main/axiom/rpc-attempt*.test.ts` / `attempt-authority.test.ts` 的每动词 capability 矩阵；清单见证据文档 §5。
6. **DEFERRED 逐条核对**：DEF-1 已由 D41 / D45 处理；DEF-2（Settings / Integrations UI 排期）M2 内未触发；DEF-3 首个发布前；DEF-4 / DEF-5 / DEF-10 ①②③ 在 M2-09 前触发，Henry 明确延期到 M3（Reviewer 角色 / 验证范围设计时）；DEF-6 ② 已在 M2-10 前复审（记录在 DEFERRED），①③ 待 M5 / M3；DEF-7 未触发（D58 选通道不是子系统替换；若走 A 的 exec seam，复审时带上）；DEF-8 V1 之后；DEF-9 M3 VerificationService brief 前；DEF-10 ④ M4。

**已知限制（随 M2 出口记录）**：agent 退出的检测延迟 = reconcile 间隔 60 s（"立即触发"订阅 command-finished 留 DEFERRED）；`attempt show` 在 agent 退出后 ≤ 1 个间隔内仍可报 `live`，且 Attempt FAILED 后 shell 存活时 liveness 仍为 PTY 语义；失败 Worker 的 shell PTY 按内核 retain 规则保留（不自动释放）；内核 `retry_of_dispatch_id` 只在 circuit-break / abandon 后链接，Axiom 的重试谱系在 `attempt_bindings` + 审计；真实 provider 认证证据待 D58 通道落地；known-environmental：`skill-recipe-shell`、`orchestration-cli-subprocess`、`mobile-web-app-session-terminal-init`、`terminal-output-frame-chunks-equivalence`（计时敏感），`pty-runtime-hidden-at-spawn-mark` 经 M2-11 修复后观察一轮 verify-main 再决定是否移出。

**决定**：M2 关闭；D52 关闭（实际分解如上，拆分 / 新增均有修订行或本条记录）。M3（Verification + Integration）计划另起 Decision；M3 前置项按 `docs/plans/M2.md` "M3 前置项"：D58 的 F3 诊断 Task、D60 的 Attempt Supervisor Task、D57 认证证据在所选通道采集、DEF-4 / 5 / 6③ / 9 复审。

**理由**：六条准则中五条有宿主或单测证据，第三条的缺口不是实现缺陷而是 harness 通道选择（D58 已决），且已有 Task 与验证方式；继续在 M2 内等待通道实现会把 Verification / Integration 的核心价值往后推。

**后果**：`docs/plans/M2.md` 标记完成；运行日志与项目镜像更新；M3 计划以 D61 为起点。

**取代规则**：无；M3 出口 Decision 记录 M3 的完成。

**修订（2026-10-20，Henry）**：批准语为"先把手上需要开发的做完，然后我们再来走之后的 V2、V3"——同一指示同时批准 D62 / D64 / D65 / D66；V2 / V3 路线草案不排期，登记为 DEFERRED DEF-15。D52 自此关闭。

## D62 · M3（Independent Verification）任务分解与顺序 — ACCEPTED（Henry 2026-10-20："先把手上需要开发的做完"，验证者 2026-10-20 提议）

**背景**：M2 按 D61 关闭（待确认）；架构 §20 的 M3 行与 §11 给出范围与两条出口标准（"故意注入的测试失败被 FAIL 拒绝并自动生成修复 Attempt"、"FAIL 不能被 review 推翻"）；D61 记录了 M3 前置项（D58 通道落地与 D57 证据、D60 Supervisor、DEF-4 / 5 / 6 ③ / 9 / 11 复审）。
**决定**：M3 按 `docs/plans/M3.md` 的 11 个 Task 执行：M3-00 F3 诊断（时间盒 1 天 → D63）→ M3-01 VerificationService 骨架 + 验证 worktree → M3-02 deterministic checks + verdict + NEEDS_FIX 结算 → M3-03 diff scope / Artifact 检查（G2）→ M3-04 acceptance 逐条评估 + 失败证据注入 + 修复 Attempt → M3-05 Reviewer advisory + 升级 + 人工处置 → M3-06 Attempt Supervisor V1（规则基线）→ M3-07 Jev 适配器 → M3-08 D58 通道落地 + 权限映射 + D57 证据 → M3-09 UI 验证面板 → M3-10 出口 e2e + 文档 + hygiene；十条出口标准见计划。
**理由**：验证链按"领取 → 运行 → 判定 → 注入 → 审查 → 展示"的依赖顺序推进；Supervisor / Jev 与通道落地与验证链解耦，可并行；宿主才能证伪的改动（M3-04、M3-08）先在诊断分支跑 e2e 再合入（M2-12 的教训）。
**后果**：`docs/plans/M3.md` 是 M3 的 PlanRevision 等价物；brief / 验证记录位置同 M2；D63 在 M3-00 之后单独提出；分解的拆分 / 合并 / 新增以本条修订行记录。粗估 5–7 个工作日。
**取代规则**：M3 出口 Decision 记录实际完成情况并关闭本条。

**修订（2026-10-21，验证者，记忆 / RSI 讨论后）**：不新增 Task，三处 brief 加零成本钩子——M3-02：每条 deterministic check 的 stdout / stderr 全文进 Artifact、`verdictDetail` 只放按失败标记切出的有界摘录，并采集 provider 的 token 用量（通道 B：`thread/tokenUsage/updated`）；M3-04：失败证据以 L0 / L1（一句话 + 摘录）+ `axiom artifact read` 配方注入修复 Attempt 的 ContextPackage，并实现只读 `axiom attempt recap --attempt <id>`（压缩后的最小定向块：Task spec、验收标准、范围、最近类型化消息、待答问题、提交配方），preamble 要求压缩后先跑它；M3-05：Reviewer 顺手产出 `lesson` Artifact（L0 / L1 / L2 + provenance + 范围键）。来源 DEF-17 / DEF-18。

**修订（2026-10-20，Henry 同意登记）**：按外部项目评估更新计划——M3-00 加入 F3 首个假设与 A′（ACP）备选；M3-07 以 Ekko Studio 的 JEV 纪律清单为参考；M3-10 hygiene 加 import 边界门禁；新增 DEF-12（投递事实 + 注入中和 + 合并）、DEF-13（harness 原生入口探测与 `axiom doctor`）、DEF-14（可视化回放 + 任务卡 / 手机审批）。

**修订（2026-10-24，M3-02 brief 定稿时）**：M3-02 只做 verdict 路径——检查运行器、verdict、NEEDS_FIX 结算、D65 的键与 D68 的验证侧、DEF-21 ⑥ 的 `candidate_unchanged`。两个钩子移走：provider token 用量（`thread/tokenUsage/updated` 只在通道 B 上有）随 M3-08 把通道 B 接到 Mission Attempt 时一起做；SUBMISSION 的进程树门（Worker 仍有活着的子 agent / 子进程时 `children_active` 拒收，或先停进程树再做 D4 快照）与 Attempt transcript 归档拆成 **M3-02b**，排在 M3-03 之后、M3-04 之前（M3-04 注入失败证据时可以引用归档的 transcript）。

**修订（2026-10-24，M3-02b brief 定稿时，Henry 选"提交后关闭终端（推荐）"）**：M3-02b 的二选一按 D76 改为"SUBMISSION 结算后存档 transcript 并关闭 Worker 终端"——不做 `children_active` 拒收，也不在 D4 快照前停进程树（两者查实后都不可行，理由见 D76）。

**修订（2026-10-25，D82）**：V1 的 Worker 姿态 = 沙盒 `workspace-write`、不弹审批、网络关闭，没有审批桥（DEF-39）；bypass 只作 policy 显式后备并写进 provenance；`repositoryTrust: third_party` 的规则不变。

**修订（2026-10-25，记忆与 skills 分期，DEF-17 / DEF-18）**：2026-10-21 的零成本钩子按 D82 重排——token 用量改从 Codex 的 JSON 事件取（无界面 Worker 不走通道 B 的 `thread/tokenUsage/updated`），连同 provider 会话 id 记进提交或结算审计，进 M3-08；`axiom attempt recap` 不做，改为任务说明在 worktree 里留一份、无界面说明要求压缩后先重读（M3-08）；M3-04 的失败证据注入（verdict 一行、失败检查名、有界摘录）已落地；Reviewer 顺手产出 `lesson` Artifact 随 D82 移出 V1，归 V1.5 的 Lesson / ConsolidationRun（DEF-17）。

## D64 · 修复 Attempt 的分支基线与验证 worktree 生命周期 — ACCEPTED（Henry 2026-10-20："先把手上需要开发的做完"，验证者 2026-10-20 提议）

**决定**：① NEEDS_FIX 之后的 seq N+1（`kind: fix` 或验证失败后的重试）从**上一 Candidate commit** 建分支 `axiom/attempt/<taskId>/<N+1>`，preamble 明示"继续上一候选树"（fixture S4 的语义）；FAILED / ABANDONED / launch 失败的重试仍从集成基线重来（既有行为）。② 验证 worktree 由 Control Plane 经 Orca worktree service 创建，detached 检出 Candidate commit，路径 `<userData>/axiom/verification/<runId>`，带 Axiom 标记不进 renderer 的 worktree 列表，验证结束（任何 verdict）即回收；重启时孤立的验证 worktree 按 runId 回收。③ Candidate diff 的比较基线 = 该 Attempt 的分支基线（集成基线或上一 Candidate），记录在 verdictDetail。
**理由**：增量修复保留 Worker 已有的正确改动，避免每次从零重做；独立 worktree 是 §11.1 的要求；不建第二套 worktree manager（AGENTS.md）。
**后果**：attempt-launcher 的基线选择按 Task stage 历史决定（M3-04）；D6 / D6a 的分支模型不变，只补充 fix 的起点。
**取代规则**：以修订行记录。

**修订（2026-10-20，验证者，M3-01 brief 定稿时）**：② 的验证 worktree 路径不再指定为 `<userData>/axiom/verification/<runId>`——路径由 Orca worktree service（`createManagedWorktree`）决定，另建目录就是第二套 worktree manager；`verification_runs.worktree_id` 记录 Orca worktree id。分支 `axiom/verify/<runId>/<claimCount>` 建自该 Attempt 的分支，创建后 `checkout --detach <Candidate commit>` 并把该分支 `branch -f` 到同一 commit（HEAD 与分支都等于 Candidate；任何偏离即 `candidate_mismatch`）；不开终端、`setupDecision: 'skip'`（依赖安装由 M3-02 的检查运行器决定并记录）；"不进 renderer 的 worktree 列表"推迟到 M3-09（M3-01 以 `lineage.orchestrationContext` 标记，供过滤）。应用重启：所有 `RUNNING` 的 run 视为过期（runtime epoch 不同）→ 回收 worktree → `QUEUED` 重排队（claimCount 递增，旧审计与 Artifact 保留）。

**修订提议（2026-10-21，端到端流程复审 L2，Henry："都记下来"；M3-03 brief 定稿前批准）**：③ 的比较基线改为**三点 diff**——scope 与危险模式检查只看候选一侧引入的改动：`git diff $(git merge-base <集成基线 HEAD> <候选>) <候选>`；修复 Attempt 为解决冲突合入了新的集成基线时 merge-base 自动前进，其他 Task 已集成的文件不再出现在 diff 里（否则冲突修复必然 `FAIL(scope_violation)`）。"上一 Candidate"仍用于证据展示（本次修复改了什么），不用于 scope 判定；verdictDetail 记录 merge-base 与集成基线 HEAD。D69 的叠加基线沿用同一规则。

**批准（2026-10-24，Henry："批准（推荐）"）**：上条修订提议生效，由 M3-03 实施——基线 = `git merge-base <axiom/integration/<missionId> 的 HEAD> <候选 commit>`，diff 加 `--no-renames`；verdictDetail.diff 记录集成基线分支与 sha、merge-base。

**修订（2026-10-24，验证者，M3-04 brief 定稿时）**：① 的落地细则——(a) 只看紧邻的上一 Attempt：它有 Submission、其 Candidate 仍为 `ACTIVE`、该 Candidate 最新的 VerificationRun 为 `FAIL` 时，seq N+1 的 worktree 以该 Candidate commit 为基建分支 `axiom/attempt/<taskId>/<N+1>`，建好后 HEAD 必须等于该 commit，否则 launch 失败（`fix_base_mismatch`），不重置、不改写任何分支；上一 Attempt 无 Submission、Candidate 已被取代或最新 run 不是 `FAIL` 时从集成基线重来。(b) FAIL 原因为 `secret_detected` 时也从集成基线重来：候选的 commit 历史里已有那段秘密，继续这棵树会把它带进集成历史；失败证据只给路径与模式名。(c) 上一 Attempt 已提交时 Orca 侧的 task 已是 `completed`，而 Orca 只给 `ready` 的 task 起新 dispatch（`retryOf` 只接失败 / 停止 / 放弃的 worker）——现状下提交后的 seq N+1 必然 launch 失败；launcher 起 Worker 前经内核公开的 `updateTaskStatus` 把它改回 `ready`（有活动 dispatch 时内核拒绝；Mission 管理的 Run 本来只由 Control Plane 改写）。ContextBuilder 与 launcher 共用同一判定（`resolveAttemptBaseline`），失败证据段与基线一致。实施：M3-04。


**当前全文（2026-10-25 整合，已批准：Henry 批准修复方案"按建议"；含上面各修订与 D79，修订行留作历史）**：
1. **修复 Attempt 的基线**（`resolveAttemptBaseline`，ContextBuilder 与 launcher 共用）：只看紧邻的上一 Attempt——它有 Submission、Candidate 仍 `ACTIVE`、该 Candidate 最新的 VerificationRun 为 `FAIL` 且原因不是 `secret_detected` → 以该 Candidate commit 为基建 `axiom/attempt/<taskId>/<N+1>`，HEAD 必须等于该 commit（否则 `fix_base_mismatch`，不重置任何分支）；集成失败（D79）→ 基线 `integration_merge`：CONFLICT 从当前集成基线 + Control Plane 预合并的旧候选，FAILED 从失败批次的合并 commit；其余情况（首个 Attempt、上一 Attempt 无 Submission、候选已被取代、最新 run 不是 FAIL、`secret_detected`）从集成基线重来。上一 Attempt 已提交时，launcher 先把 Orca task 改回 `ready`（有活动 dispatch 时内核拒绝）。
2. **验证 worktree**：由 Orca worktree service（`createManagedWorktree`）创建；分支 `axiom/verify/<runId>/<claimCount>` 建自 Attempt 分支，随后 `checkout --detach <Candidate>` 并 `branch -f` 到同一 commit，HEAD / tree / ref / detached 四项核验（偏离即 `candidate_mismatch`）；不开终端；验证结束（任何 verdict）即回收；应用重启时 `RUNNING` 的 run 回收 worktree 后重新 `QUEUED`（claimCount 递增，旧审计与 Artifact 保留）；不进 renderer 的 worktree 列表（M3-09 过滤）。
3. **scope 判定基线 = 三点 diff**：`git diff --no-renames $(git merge-base <axiom/integration/<missionId> 的 HEAD> <候选>) <候选>`；verdictDetail.diff 记录集成基线分支与 sha、merge-base；"上一 Candidate"只用于证据展示（本次修复改了什么）。

**修订（2026-11-09，D88）**：第 1 条"上一 Attempt 无 Submission → 从集成基线重来"收窄——上一 Attempt 没有 Submission 就结束（被打断、失败、被监工停止），且结算前拍下了非空、未越出 `allowedPaths` 的保全快照时，后继 Attempt 从该快照起步（新的基线种类，随 M3-06-2b；被打断的是修复 Attempt 时同时保留"失败候选 + 验证摘录"）。快照不是候选，第 3 条的三点 diff 与范围判定不变。快照为空、越界或拍不了 → 从被打断的 Attempt 自己的起点重来（基线回溯越过它，随 M3-06-2a）。

## D65 · V1 验证策略语义（`Policy.verificationRules` 的受支持键）— ACCEPTED（Henry 2026-10-20："先把手上需要开发的做完"，验证者 2026-10-20 提议）

**决定**：`verificationRules` 只接受：`repositoryGates`（`{ low | medium | high: string[] }`，按 Task `risk` 追加在 `requiredEvidence` 之后运行的仓库门禁命令；fixture 默认空）、`timeBudgetMinutes`（单次 VerificationRun 上限，默认 30）、`inconclusiveRouting`（`specialist | human`，默认 `specialist`：先 Reviewer 再人）、`nonCodeTasks`（`artifact_only | human_confirm`，默认 `human_confirm`）、`dangerousPathPatterns`（默认 `.github/workflows/**`、lockfile、`package.json`、`.axiom-work/**`；命中且不在 Task scope → `INCONCLUSIVE(dangerous_change)`）；未知键被 `axiom.mission.policy.update` 拒绝（schema）。verdict 规则：任一 deterministic check `fail` → `FAIL`；全部 `pass` → `PASS`；无 `fail` 但有 `inconclusive` → `INCONCLUSIVE`；`skipped` 必须带策略依据。
**理由**：§6 把这些载荷留为 JSON；V1 需要可测试的最小语义，且 FAIL 的定义必须机械。
**后果**：术语表 §4.8 与 control-plane.md 的 Verification 节记录键与默认值；M3-02 / M3-03 实现。
**取代规则**：以修订行记录新增键。

**修订（2026-10-21，端到端流程复审，Henry："都记下来"）**：① **内置 secret scan 为不可关闭的出厂门禁**——候选快照会把 Worker 工作区里 `.gitignore` 之外的新文件（`.env` 副本、日志、下载物）一并收进候选，而 `dangerousPathPatterns` 只看路径不看内容；M3-03 在 scope 检查之后对候选 diff 跑内置的 secret 模式扫描（复用 M2-02 ContextBuilder 的脱敏模式：PRIVATE KEY 块、provider token 前缀、AKIA 等；policy `secretPatterns` 只能追加、不能移除），命中 → `FAIL(secret_detected)`，证据只记路径与模式名、不记内容。② 新增键 `setupCommands: string[]`——验证 worktree 在 `requiredEvidence` 之前运行的环境准备命令（如 `pnpm install --frozen-lockfile`；fixture 默认 `[]`）；失败按 D68 记 `environmental` → `INCONCLUSIVE(environment)`，不是 FAIL。完整的仓库 environment profile（服务、env 文件物化、端口 / 数据库名分配）见 DEF-20 ③。

**修订（2026-10-24，D68 批准后，M3-02 brief 定稿时）**：新增键 `retryOnce: string[]`（命令前缀：命令等于前缀，或以"前缀 + 空格"、"前缀 + 冒号"开头即命中；默认覆盖常见测试命令 `pnpm test`、`pnpm run test`、`npm test`、`npm run test`、`yarn test`、`yarn run test`、`bun test`、`bun run test`、`npx vitest`、`vitest`、`npx jest`、`jest`、`pytest`、`python -m pytest`、`go test`、`cargo test`，lint / typecheck / build 不在内）与 `knownFlaky: string[]`（与抽取出的失败名 `<文件> > <测试路径>` 匹配，`*` 为通配）。check 结果加 `environmental`（D68）。verdict 规则补全：任一 `fail` → `FAIL`；否则任一 `environmental` → `INCONCLUSIVE(environment)`（直接交人）；否则任一 `inconclusive`（`flaky` / `known_flaky`）→ `INCONCLUSIVE`（按 `inconclusiveRouting`）；否则全部 `pass` → `PASS`；没有任何命令 → `INCONCLUSIVE(no_checks)`（按 `nonCodeTasks`）。`axiom.policy.update` 增加可选的 `verificationRules` 补丁，未知键拒绝；已存的 JSON 照旧可读，运行器读到不合 schema 的值 → `INCONCLUSIVE(policy_invalid)`，交人。

**修订（2026-10-24，M3-03 brief 定稿时，验证者；同日 D64 修订批准）**：① **路径模式语义**（`scope.allowedPaths` 与 `dangerousPathPatterns` 共用，`src/shared/axiom-contract/path-patterns.ts`）：仓库相对 POSIX 路径；条目覆盖它匹配的路径及其下全部路径；`*` / `?` 只在一个路径段内匹配，`**` 匹配任意多段（含零段），其余字符一律按字面（无字符类、无取反）；`.` = 整个仓库；绝对路径或含 `..` 段的条目无效、不授权任何路径，记入证据；区分大小写，点文件无特殊处理。② **"Task scope 明确包含"**：覆盖该危险路径的 allowedPaths 条目本身（按字面路径读）也匹配该危险模式；`.`、`src/`、`**` 这类宽条目不算。③ **默认 `dangerousPathPatterns`** 改写为显式的任意深度形式，并按 Orca 文档复审（2026-10-22，篡改规则的路径部分与 agent 配置）扩充为：`.github/workflows/**`、`.github/actions/**`、`.gitlab-ci.yml`、`.circleci/**`、`.husky/**`、`.pre-commit-config.yaml`、`**/lefthook.yml`、`**/package.json`、`**/pnpm-lock.yaml`、`**/pnpm-workspace.yaml`、`**/package-lock.json`、`**/yarn.lock`、`**/.npmrc`、`**/vitest.config.*`、`**/vitest.workspace.*`、`**/jest.config.*`、`**/playwright.config.*`、`**/eslint.config.*`、`**/.eslintrc*`、`**/.oxlintrc*`、`**/AGENTS.md`、`**/CLAUDE.md`、`**/.claude/**`、`**/.codex/**`、`**/.agents/**`、`**/.mcp.json`、`.axiom-work/**`；policy 给出的列表仍整体替换默认值。内容型篡改规则（删除 / 跳过测试、放宽断言、新增 lint-disable）、Worker Artifact schema 与非代码 Task 路径拆到 M3-03b。④ **`secretPatterns: string[]`**：JavaScript 正则源码（无 flag），逐文件匹配候选新增的行；只能追加，内置三类 `private_key` / `provider_token` / `aws_access_key_id` 不可移除；无法编译的正则在写入时拒绝；证据只记路径与模式名（追加项记 `policy:<序号>`）。⑤ **diff 检查不短路确定性命令**：越界或含密钥的候选照常跑完命令（给修复 Attempt 完整证据），verdict 仍为 FAIL——即出口 4 的"即使全部测试通过"。verdict 优先级：`secret_detected` → `scope_violation` → 任一 check fail（`checks_failed`）→ diff 不可得（`environment`，detail 为 `integration_base_unavailable` / `merge_base_unavailable` / `diff_unavailable`）→ 新增内容超过扫描上限（`diff_too_large`）→ `dangerous_change` → 上条修订的其余规则；diff 检查给出的 INCONCLUSIVE 一律直接交人。⑥ 三点 diff 用 `--no-renames`（重命名记为删除 + 新增，越界的源路径不会藏在新名字后面）；生成文件（`out/`、`dist/`、lockfile）只记录。

**修订（2026-10-24，M3-03b brief 定稿时，验证者）**：⑦ **内容型篡改规则**（三点 diff 的新增 / 删除行，逐文件净计数——新增次数减删除次数，移动或重排的行不计；证据只记路径、规则名与次数，不记内容）：测试文件（新键 `testPathPatterns`，默认 `**/*.test.*`、`**/*.spec.*`、`**/__tests__/**`、`**/test_*.py`、`**/*_test.py`、`**/*_test.go`，给出即整体替换）被删除——内容完全相同的新增测试文件（纯移动 / 改名）或 allowedPaths 有条目字面等于该路径（Task 要求删除）除外；测试文件里跳过 / 聚焦 / 待办标记净增加（`.skip` / `.only` / `.todo` / `.skipIf` / `.runIf` / `.fails`、`xit` / `fit` 一类、pytest / unittest 的 skip / xfail、Go 的 `t.Skip`）；测试文件里断言调用净减少（`expect(` / `assert…(` / Python `assert` / `.should` / Go `t.Error|Fatal|Fail…`）；任意文件里 lint / 类型检查 / 覆盖率抑制注释净增加（`eslint-disable`、`oxlint-disable`、`biome-ignore`、`@ts-ignore`、`@ts-nocheck`、`@ts-expect-error`、`# noqa`、`# type: ignore`、`pylint: disable`、`nolint`、`istanbul` / `c8` / `v8 ignore`）→ `INCONCLUSIVE(test_tampering)`，直接交人；检查同时失败时仍是 `FAIL(checks_failed)`，篡改发现随证据进修复 Attempt。⑧ **非代码 Task**（`requiredEvidence` 去空白后为空；仓库门禁照跑）：Submission 引用的 Artifact 至少一个，且非空、文本类为合法 UTF-8、JSON 可解析，否则 `FAIL(artifact_missing | artifact_invalid)`；Artifact 读不出来是存储问题 → `INCONCLUSIVE(environment)`（`artifact_unreadable`）；通过后即使门禁全绿也不 PASS，而是 `INCONCLUSIVE(non_code)`（取代 `no_checks`）：`human_confirm` → 人，`artifact_only` → 按 `inconclusiveRouting`。代码 Task 的 Artifact 检查只记证据（`verdictDetail.artifacts`）。按 kind 的内容 schema 等 TaskSpec 有 `requiredArtifacts` 时（M5 Planner v2）再定义。⑨ verdict 优先级：`secret_detected` → `scope_violation` → `checks_failed` → `artifact_missing` / `artifact_invalid`（非代码）→ `environment`（diff 不可得或非代码 Artifact 读不出）→ `diff_too_large` → `test_tampering` → `dangerous_change` → 检查的 `environment` → `flaky` / `known_flaky` → 被跳过的检查（`environment`）→ `non_code` → `PASS`；`policy_invalid` 不变。


**当前全文（2026-10-25 整合，已批准：Henry 批准修复方案"按建议"；含上面各修订，修订行留作历史）**：
- **受支持的键**（未知键被 `axiom.policy.update` 拒绝；存量 JSON 不合 schema → `INCONCLUSIVE(policy_invalid)`，交人）：`repositoryGates`（`{ low | medium | high: string[] }`，按 Task risk 追加在 `requiredEvidence` 之后；fixture 默认空）；`setupCommands: string[]`（`requiredEvidence` 之前的环境准备；失败 = `environmental`）；`timeBudgetMinutes`（默认 30）；`inconclusiveRouting: specialist | human`（默认 specialist）；`nonCodeTasks: artifact_only | human_confirm`（默认 human_confirm）；`dangerousPathPatterns`（默认清单见 M3-03 修订 ③，给出即整体替换）；`secretPatterns: string[]`（只追加，内置 `private_key` / `provider_token` / `aws_access_key_id` 不可移除）；`retryOnce: string[]`（命令前缀，默认覆盖常见测试命令）；`knownFlaky: string[]`（按失败名匹配，`*` 通配）；`testPathPatterns`（默认见 M3-03b 修订 ⑦，给出即整体替换）；`integrationGates: string[]`（D92 b，2026-11-16 补记：合并树回归在 setup 与该 Task 的命令型验收项之后追加的门；缺省时按 high → medium → low 取 `repositoryGates` 第一个已定义的档，显式 `[]` 表示合并树不跑门）。
- **路径模式**：仓库相对 POSIX 路径；条目覆盖匹配的路径及其下全部路径；`*` / `?` 只在一个路径段内，`**` 跨任意多段；其余字符按字面；`.` = 整个仓库；绝对路径或含 `..` 的条目无效；区分大小写。"Task scope 明确包含" = 覆盖该危险路径的条目本身也匹配危险模式。
- **check 结果**：`pass / fail / environmental / inconclusive / skipped`（skipped 须带策略依据）；`retryOnce` 命中的失败重跑一次，通过记 `flaky`；`knownFlaky` 名单内记 `known_flaky`。
- **diff 检查**（三点 diff，D64 当前全文第 3 条；不短路确定性命令）：越界 → `FAIL(scope_violation)`；新增行命中密钥 → `FAIL(secret_detected)`（证据只记路径与模式名）；危险路径未被明确包含 → `INCONCLUSIVE(dangerous_change)`；超过扫描上限 → `INCONCLUSIVE(diff_too_large)`；内容型篡改（测试文件删除、跳过 / 聚焦标记净增、断言净减、抑制注释净增）→ `INCONCLUSIVE(test_tampering)`；diff 检查给出的 INCONCLUSIVE 一律直接交人。
- **非代码 Task**（`requiredEvidence` 去空白后为空）：Artifact 缺失或无效 → `FAIL(artifact_missing | artifact_invalid)`；读不出 → `INCONCLUSIVE(environment)`（`artifact_unreadable`）；否则 `INCONCLUSIVE(non_code)`（human_confirm → 人，artifact_only → 按 inconclusiveRouting）。
- **verdict 优先级**：`secret_detected` → `scope_violation` → `checks_failed` → `artifact_missing` / `artifact_invalid`（非代码）→ `environment`（diff 不可得或非代码 Artifact 读不出）→ `diff_too_large` → `test_tampering` → `dangerous_change` → 检查的 `environment` → `flaky` / `known_flaky` → 被跳过的检查（`environment`）→ `non_code` → `PASS`；`policy_invalid` 独立。deterministic FAIL 不可被任何 review 推翻。
## D66 · Reviewer 角色契约（只读 AgentSpec + `ReviewProposal` + 只作用于 INCONCLUSIVE）— ACCEPTED（Henry 2026-10-20："先把手上需要开发的做完"，验证者 2026-10-20 提议）

**决定**：Reviewer 是 Mission Intelligence 的第三个角色（Planner、Reviewer、Replanner），与 Planner 同一启动方式（attempt-launcher，`permissions.write = []`，只读 worktree 检出 Candidate commit）；输入 = Task + acceptance + diff 摘要 + VerificationRun 结果 + 仓库规则；输出 `ReviewProposal`（schema 进 `axiom-contract`：逐条 acceptance 的 `pass | fail | inconclusive` + 理由 + 证据引用，整体建议 `PASS | FAIL | HUMAN_REVIEW`，风险列表），经 `axiom verification review --run <id> --file <path>`（envelope capability）提交；Control Plane 只在 run 为 `INCONCLUSIVE` 时接受提案并据此收敛，**对 deterministic FAIL 的提案一律拒绝**（拒绝码复用 Orca 词汇 + 审计）；Reviewer 的 skills（DEF-4）在 M3-05 brief 定稿前复审。
**理由**：§11.2 第 5 层"Reviewer（LLM，advisory）只能对 INCONCLUSIVE 给出收敛建议"；复用 Planner 的通道避免第二套角色启动路径。
**后果**：D48 的 Planner 契约扩展为"只读角色"的通用形态；M3-05 实现；D60 的 Supervisor 与 Reviewer 的边界：Supervisor 看运行中的 Attempt，Reviewer 看已提交的 Candidate。
**取代规则**：以修订行记录。


**修订（2026-10-25，已批准：Henry "按建议"，D73 / D78 之后）**：Reviewer 提交（`axiom verification review`）不再用 envelope capability，按 D73 由宿主核实调用方会话，与 Planner 同属 D78 的 `attempt` 类；人工处置 `axiom.verification.resolve` 为 `desktop_only`（D78）。

## D63 · F3 诊断结论与 D58 通道落地方式：B（Orca 结构化 / app-server 通道）可行，三项有界修复进 M3-08；A 继续作后备；A′（ACP）入坑 — ACCEPTED（整合版，Henry 2026-10-25："按建议"；验证者 2026-10-21 提议；现行条文见文末"当前全文"）

**背景**：D58 把 B 定为首选、A 为后备，并要求先做时间盒的 F3 诊断（M3-00）。M3-00 attempt 1（`098c5798c5`，合入 `e8cdd3da29`）交付了因果链、按可能性排序的候选原因与确定性测试、扩展后的验证者本地 smoke（捕获 app-server 子进程的 stdin / stdout / 退出码、会话存储与 journal 快照）和手工探针 `codex-app-server-probe.command`；验证者在宿主上跑了探针（两次）与三次结构化 smoke（记录 `.axiom-work/verifications/M3-00-f3.md`）。

**事实（宿主，Codex CLI 0.163.0，隔离 HOME）**：
1. **传输假设被证伪**：裸 stdio `codex app-server`、显式 `--listen stdio://`、managed-daemon 的 Unix socket + WebSocket 三种方式都能用 Orca 原样的 `initialize` 帧完成 `thread/start` + 一个真实 `turn/start`（`PROBE_OK`，4.7 s）；不需要新参数、不需要换协议。
2. **F3 的真实起因是 Orca 自己的首轮投递判定**：结构化宿主对首条 preamble 回 `pending`（由 provider 回显 `item/started userMessage` 在几百毫秒后结算），而 `sendStructuredWorkerPreamble` 只认 `accepted`，把 `pending` 当 `operation_unknown` → 失败启动拆除（关 stdin、会话被 Orca 自己停掉，子进程退出码 0）→ `start_unknown` → 60 s 后 recovery 记 `Planner process exited`。线上证据：`turn/start` 42.493 得到 `inProgress`，Orca 在 42.540 关闭 stdin；`worker_dispatches.last_error` = "The dispatch preamble was submitted but not acknowledged (pending)"。上游 Orca 在 fork 之后已重写该路径（`sendAgentTurn`，`'accepted' | 'pending'`，#22821 … #27925），属于 163 个 Codex / 结构化提交漂移的一部分。
3. **18 行修复在诊断分支上验证通过**（`axiom/verify-diag/M3-00` `b239f8b196`，不合并）：`pending` 时等待 `host.waitForSendSettlement` 再判定。之后真实 Planner 工作了 9 分钟、写出提案、调用 `axiom plan propose` → 被 Manual 姿态（`on-request` + `workspace-write`）的沙盒挡住 Axiom socket（`runtime_access_denied` EPERM），Codex 升级权限请求 → `waitingOnApproval`，无人应答。
4. **换成 Orca 出厂的 Yolo 姿态**（`--dangerously-bypass-approvals-and-sandbox` → `never` + `danger-full-access`，TUI 通道一直如此）：**真实 Codex Planner 在 B 通道端到端完成**——13.5 min，`PLAN_REVIEW`，`planrev_916dfdd2a12d`（12 Task / 15 边 / 3 根 / 4 里程碑，provenance `planner / codex`），`planner.started → proposed → stopped`。这是 M2 出口准则 3 缺的 D57 `codex` 认证证据（通道 B，`subscription` 接入）。其间 `plan propose` 第一次因 `no_active_sender_terminal` 失败（结构化通道的 shell 没有 `ORCA_TERMINAL_HANDLE`），agent 自己用 `attempt show` 查到 `structworker_…` 句柄、加 `--from` 后成功。

**决定（提议）**：
1. **B 成立**，按 D58 落地到 M3-08，三项有界修复：① `sendStructuredWorkerPreamble` 的结算等待进产品代码（以 worker readiness 预算为上限；仍 `pending` 才算 `operation_unknown`；单测覆盖 accepted / rejected / 超时三种），上游的 `sendAgentTurn` 重写登记为 D56 候选（UPSTREAM-3），不作为前置；② D58 权限映射规则 V1：每个 Axiom Attempt 都用 `approvalPolicy: never` + `sandbox: danger-full-access`（与 TUI 通道一致），隔离靠每 Attempt 的 worktree，范围靠验证时的 diff scope 检查（M3-03），映射结果写进 AgentSpec provenance；Manual 姿态留给 M4 的 ApprovalGateway 桥接（否则无头 Worker 会停在 `waitingOnApproval`）；③ 结构化通道的发件身份：preamble 配方带 `--from <assigneeHandle>`（或向 app-server 子进程环境导出等价变量），不让 agent 自己去猜。
2. **A（`codex exec`）保持后备**，不实现；触发条件：M3-08 的三项修复在宿主 smoke 上失败，或 Codex 后续版本让 app-server 通道不可用。
3. **A′（ACP）入坑**：DEFERRED DEF-16，V2 多 harness 时按"每个 adapter 单独认证（权限、恢复、提交）"评估；不是 F3 的修复，也不引入依赖。
4. D57 `codex` 组合的状态从 provisional 改为 **certified（通道 B，Planner 角色）**；Worker 角色的认证在 M3-08 的 smoke 里补（`attempt submit` 走同一通道、同一句柄规则）。

**理由**：三次宿主运行把原因定位到两层（Orca 的 pending 判定 + 沙盒姿态），每层都有最小修复并已在宿主上证明；B 保留了 Orca 的会话 / journal / 恢复基础设施，A 只在 B 不可用时才值得再建一条通道。

**后果**：`docs/plans/M3.md` M3-08 行改写为上述三项 + Worker smoke；`known-environmental` 无变化；smoke 默认参数改为 bypass（`.axiom-work/smoke/codex-args.env`）；诊断分支 `axiom/verify-diag/M3-00` 保留为证据。

**取代规则**：D58 的"B 首选 / A 后备"不变；本条的修复清单以修订行记录；若 M3-08 转向 A，另起 Decision。

**补充（2026-10-21，端到端流程复审，Henry："都记下来"）**：决定 2 的权限映射 V1（`never` + `danger-full-access`）等于"信任仓库内容"——隔离只管写入（per-Attempt worktree + M3-03 diff scope），管不住 Worker 的读取与外联；第三方仓库里的 README / issue / 代码注释注入可以让 Worker 读用户 home 或外发数据。V1 的处理：① Mission 加 `repositoryTrust: own | third_party`（创建时由用户声明，默认 `own`，进 policy 与审计）；`third_party` 在 V1 只允许只读的 Planner / Reviewer Attempt（`permissions.write = []`），Worker Attempt 拒绝启动（`runtime_posture_untrusted`）；② 已知限制写进 `docs/ARCHITECTURE.md` §11.3 / §16.4 与 CompletionReport 风险栏（"V1 Worker 在用户真机上以 harness 的 bypass 姿态运行"）；③ Worker 侧网络出口策略与容器 / VM 执行（Orca 的 SSH / remote 运行时指向一台 VM）入坑 DEF-20 ④，V2 决定。落点：① M3-08（与姿态映射模块同处）、② M3-10 文档。

**修订提议（2026-10-21，Claude / Codex 桌面应用对照，Henry："同意"；随 D63 一并批准）——审批桥：V1 姿态改为 `workspace-write` + Control Plane 确定性回答 harness 的审批请求，`danger-full-access` 降为后备**：
① **背景**：决定 2 选 `never` + `danger-full-access`，是因为 Manual 姿态（`on-request` + `workspace-write`）下 Codex 对被沙盒挡住的 `axiom` CLI 调用发起升级请求（app-server `item/commandExecution/requestApproval`），无人应答就停在 `waitingOnApproval`（`M3-00-f3.md` §3）——问题不在沙盒本身，而在没有人回答这条协议消息。Claude Code 的同类机制是 allow 规则与 `PermissionRequest` hook（替用户回答），并有一小组动作任何模式都不自动批准（Claude Code 桌面文档）。
② **决定（提议）**：Mission 管理的结构化会话，其审批请求不路由到 native chat UI，而由 Control Plane 的**审批桥**确定性回答：(a) **放行**——仅限 Axiom CLI 的精确调用：可执行文件解析为 Axiom 自带 CLI 的绝对路径（拒绝相对路径、worktree 内的同名文件与 PATH 遮蔽），子命令属于该角色允许的动词集（Planner：`plan propose`、`attempt show`；Worker：`attempt submit | ask | blocked | handoff | inform | request | request-subtask | check`；Reviewer：`verification review`），整条命令不含 shell 元字符（`;`、`&&`、`|`、反引号、`$(`、重定向等），按 argv 而非字符串匹配；(b) **其余请求**按 policy `escalationRouting: deny | human`——默认 `deny`：回给 agent 一条带原因的拒绝（"未被 AgentSpec 授权；需要时发 REQUEST 或 ask"），审计 `approval_bridge.denied`；`human`：生成 Approval 请求进待处理项，等待期间按 DEF-20 ① 停表；(c) **底线清单**——任何 policy 都不能让审批桥自动放行：Attempt worktree 根之外的写入、凭据与 home 下的敏感路径、`git push` / 改写历史 / 删除分支、非白名单网络。网络与依赖需求由 `AgentSpec.permissions.network` 与 env profile（DEF-20 ③，依赖由 Control Plane 在 worktree 里预装）满足，不靠 Worker 升级。
③ **V1 姿态**：Planner / Worker / Reviewer 统一 `workspace-write`（网络关闭、写入限 Attempt worktree）+ `approvalPolicy: on-request` + 审批桥；`never` + `danger-full-access` 仅在审批桥的宿主 smoke 失败时作为后备（即决定 2 的现文）；姿态映射与审批桥的每次回答写进 AgentSpec provenance 与审计。
④ **跨 harness**：同一规则集按 harness 渲染——Codex 走 app-server 的审批应答；Claude Code 走每 Attempt 物化的 worktree 级 allow 规则 / `PermissionRequest` hook（随 D57 认证 `claude` 时实现）。
⑤ **代价与边界**：被放行的命令在沙盒外执行，所以只放行精确 argv；审批桥不经 DecisionEngine 定性（Decision Engine 边界：不得覆盖授权与文件系统范围）；它缩小 D63 补充所述"信任仓库内容"缺口里的读取与外联部分，但第三方仓库仍按 `repositoryTrust` 规则处理；M4 的 ApprovalGateway 复用审批桥的规则与审计，不另建。
**后果**：M3-08 的第 ② 项改为"审批桥 + `workspace-write` 首选，`danger-full-access` 后备"；M3-08 的宿主 smoke 需证明：Planner 的 `plan propose` 与 Worker 的 `attempt submit` 经审批桥放行，一条越界写入被拒且 Task 不卡死；`codex-structured-permission-policy.ts` 的 Manual 映射对 Mission 会话改为接审批桥。

**修订提议补充（2026-10-22，Orca 文档复审，Henry："可以按照这个登记进仓库"；随 D63 一并批准）——Worker CLI 作用域**：
① **背景**：Orca 的 SSH 文档写明，host 上的 `orca` CLI 默认只能到达该 host 自己的终端与 orchestration 消息，可以向派发它的 coordinator 汇报，碰不到其他 host、桌面控制、账号与设置，放宽要逐 host 手动开启（`claude/orca-docs-review-v1.md` §2 第 7 条）。Axiom 的 Worker 经同一个 runtime socket 调 `axiom` CLI；如果 runtime 不按调用方区分，Worker 就可能借这条通道调用 `orca` 的其他命令组（agent launch、worktree create、terminal send、browser、linear），等于自行 spawn、广播或借用 app 的凭据。
② **决定（提议）**：(a) Worker 的 `axiom` CLI 凭绑定单个 Attempt 的令牌调用，只能执行本角色动词集里的 report-up 动作（与审批桥是同一份动词集），令牌随 Attempt 结算失效；(b) runtime 侧按调用方（Attempt 令牌 / 发起终端）做 RPC 白名单，Mission 管理的终端默认拒绝 `orca` 的其他命令组——这是审批桥之外的纵深防御；(c) M3-08 先核实现状（runtime 现在是否按调用方区分 RPC），结论写进 M3-08 brief。
**后果**：M3-08 的宿主 smoke 加一条：Worker 终端里调用 `orca worktree create` 与 `orca agent launch` 被拒并留审计，Task 不卡死。


**当前全文（2026-10-25 整合，已批准：Henry "按建议"，`claude/fix-plan-v1.md` ④；上面的决定 2、决定 1 ③ 与决定 4、补充 ① 的"`third_party` 只许只读 Attempt"、Worker CLI 作用域补充 (a) 的"Attempt 令牌"由本段取代，原文留作历史）**：
1. **通道**：Codex Attempt 走 Orca 结构化（app-server）通道 B；A（`codex exec`）保持后备、不实现；A′（ACP）见 DEF-16。决定 1 ① 的首轮 `pending` 判定先在 UPSTREAM-3 之后的底子上复核（上游 `sendAgentTurn` 已改写这条路径），仍有问题才加 Axiom 修复。
2. **V1 姿态 = 沙盒**：Planner / Worker / Reviewer 统一 `workspace-write`（可写根只有 Attempt worktree，网络关闭）+ `approvalPolicy: on-request`；Claude Code 用每 Attempt 物化的 worktree 级允许规则 + `PermissionRequest` 钩子。Worker 不写 `.git`（候选快照由 Control Plane 做，D4）。测试工具在沙盒里写缓存的问题由 M3-08 冒烟暴露，按需把缓存指到 worktree 或 TMPDIR。
3. **审批桥**（修订提议 ②–⑤ 原样批准）：Mission 会话的审批请求不进 native chat，由 Control Plane 确定性回答，复用 Orca 现成的处理路径（`src/main/codex/codex-server-request-disposition.ts`、`agentSession.respondToApproval` 背后的服务），不另建；只放行精确 argv（Axiom 自带 CLI 的绝对路径 + 该角色的动词集 + 无 shell 元字符）；其余按 `escalationRouting: deny | human`（默认 deny，回给 agent 带原因的拒绝）；底线清单永不自动放行；每次回答写进 AgentSpec provenance 与审计；不经 DecisionEngine。M4 的 ApprovalGateway 复用同一规则与审计。
4. **bypass 只作后备**：policy `workerPosture: sandboxed | bypass`（默认 `sandboxed`），只在某个 harness 的审批桥宿主冒烟失败时显式选用；写进 AgentSpec 与 CompletionReport 风险栏；`repositoryTrust: third_party` 永远不能用 bypass。
5. **身份**：撤掉决定 1 ③ 的 `--from <assigneeHandle>`。结构化 Worker 用宿主核实的会话身份（D73 第 3 条；上游已有 `structuredAgentCliSourceEvidence` 与按注入环境里的 Orca session id 解析调用方）。M3-08 在宿主上证明两种通道都能解析出调用方之后，删掉 `assertAttemptRequestAuthority` 里 `ctx.orchestrationCaller?.address ?? caller.from` 的参数回退。Worker CLI 作用域补充的 (b)(c) 由 D78 落实（人做的决定只接受桌面应用、Agent 会话的第二层拒绝），(a) 的 Attempt 令牌按 D73 不做。
6. **`repositoryTrust: own | third_party`**（补充 ①）：保留；`third_party` 允许 Worker Attempt，但只能在 sandboxed 姿态下（`runtime_posture_untrusted` 改为只在 bypass 下拒绝），这样 V1 第 12 条的 Blind External fixture 能按第三方仓库正常运行。补充 ② 的已知限制改为"选用 bypass 后备时"才进风险栏；补充 ③（网络出口与容器 / VM 执行，DEF-20 ④）不变。
7. **认证**：决定 4 改为——codex 的 Planner 证据（M3-00-f3，bypass 姿态）保留为历史，组合状态仍为 `provisional`；M3-08 在 sandboxed 姿态下取得 Worker 证据（`RUNNING → SUBMITTED → VERIFIED`）后改为 `certified`；claude 跑通到 `SUBMITTED`。`certified-providers.ts` 与 D57 修订行同步。
**后果**：M3-08 brief 按本段重写（token 用量、三条 ACP 启动配置与结构化 harness 一致性 smoke 等原有增补保留）；宿主冒烟证明：Planner 的 `plan propose` 与 Worker 的 `attempt submit` 经审批桥放行；越界写入与 `orca worktree create` / `orca agent launch` 被拒并留审计，Task 不卡死。

**修订（2026-10-27，M3-08b brief 定稿时，验证者）**：Claude Code 的两种通道按本段落地——Worker 走 **A**（`claude -p --output-format stream-json`，与 codex 同一个无界面运行器与 PTY 包装壳，宿主在退出时提交；`--permission-mode acceptEdits`、`--setting-sources=`（空：不读用户 / 项目 / 本地设置，仓库里的钩子与权限都进不来）、Axiom 写的 `--settings` 文件（权限规则 + Claude 自己的 OS 沙盒：`sandbox.enabled` + `failIfUnavailable`、网络关闭、只许写 worktree）、`--strict-mcp-config` 只带允许名单；无界面模式下未放行的工具由 CLI 自动拒绝并记在 `result.permission_denials`，不会卡住）；Planner 走 **B**（Orca 的 Agent SDK 结构化通道），Axiom 只对 Mission 会话钉：`settingSources: []`、`skills` 允许名单、权限规则文件（只读工具 + `git log/diff/show` + 精确的 `axiom plan propose` 前缀；写与联网工具一律拒绝），权限模式仍是 Orca 的 `ask`，**规则之外的提示由 Claude 的提示登记器对 Mission 会话直接拒绝**（`denySafeResult`，审计 `attempt.permission_denied`）——这就是第 3 条审批桥对 Claude 的落地：默认拒绝、精确 argv 靠规则放行、不经 DecisionEngine。codex 的 Planner 在 M3-08b 不动（权限模式仍来自用户保存的选择），钉死与 codex 侧审批桥列为后续（M3.md）。

**修订（2026-11-05，D87 / DEF-48，Henry："我同意"）**：审批桥（2026-10-21 修订提议的"Control Plane 确定性回答 harness 审批请求"）加一条约束——桥只在沙盒姿态（`workspace-write`、网络关闭）已经由 harness 自己强制的前提下，回答 policy 明确授权的动作类；不得替 provider 模仿它没有提供的权限模式，也不得把 Control Plane 的检查当作比 harness 自身更强的防线（T3 Code `docs/internals/adding-a-provider.md` 的同一教训："T3's check is weaker than the agent's own enforcement"）。harness 提供哪些模式由能力旗（DEF-48 ②）声明，没有证据的模式按不存在处理。

## D67 · V1 平台范围：macOS 与 Linux；Windows 定为 V1.x — ACCEPTED（Henry 2026-10-21："windows 定为 1.x 版本，先做 macos 和 linux"）

**背景**：AGENTS.md 与架构把 macOS / Linux / Windows 都列为目标平台，但流水线只有 macOS 宿主（Henry 的 Mac Studio）与托管 CI（Linux）；V1 出口前没有任何 Windows 证据（fixture e2e、打包冷启动、WSL 通道）。2026-10-21 端到端流程复审（`claude/flow-review-v1.md` 缺口 14）把它列出，Henry 决定推迟。
**决定**：
1. V1（M0–M5 出口）的验证证据范围 = macOS + Linux；章程 §11 "演示可复现"与 §8 第 16 条的自动化断言只要求这两个平台。
2. Windows 支持定为 **V1.x**：V1 出口 Decision 时为它建 V1.x 计划——Windows 宿主上的 fixture e2e（各里程碑出口 spec）、打包产物冷启动与 egress 断言、WSL 通道的 Attempt 认证（D57 矩阵加 `platform` 维度），通过后才宣布支持；清单登记在 DEF-20 ⑩。
3. 代码规则不变：AGENTS.md 的跨平台要求（不假设 POSIX 路径 / shell / 进程行为 / 快捷键；保留子进程启动、路径构造、Windows shell shim、WSL、bundled ripgrep、原生模块打包、SSH 路由、平台快捷键标签的既有抽象；平台相关行为放在显式运行时判断之后）继续作为 Worker brief 的固定规则与验证的审查项，V1.x 不应需要重写。
4. 交付：V1 的安装说明与首次运行页只提供 macOS / Linux；Windows 构建不纳入 V1 交付物。
**理由**：Windows 验证需要一台 Windows 宿主与一轮 harness 认证，V1 的价值在闭环本身；保留代码抽象让推迟不变成债务。
**后果**：M3-10 / M4 / M5 的出口 e2e 只在 macOS 宿主 + Linux CI 上要求证据；`docs/PROJECT_CHARTER.md` §9 与 `docs/ARCHITECTURE.md` §20 在 V1 出口 Decision 时一并修订（本条先以 Decision 记录，不单独改章程）。
**取代规则**：V1.x 计划的 Decision 取代第 2 条的触发点。

**修订（2026-11-15，D89 第 4 条，已批准）**：0.x 只保证 macOS；Linux 的 e2e 证据在 1.0 之前补。V1 = macOS 与 Linux、Windows 为 V1.x 不变。

## D68 · 环境性失败与工作性失败分离：Attempt 的 `interrupted` 结算类别、验证的 `environmental` 分类、flaky 重跑规则 — ACCEPTED（Henry 2026-10-23："批准D68，可以按照计划继续"；验证者 2026-10-21 提出，端到端流程复审缺口 1）

**背景**：现在 Attempt 没有 Submission 就退出一律 FAILED / STOPPED → NEEDS_FIX（消耗 `retryPolicy.maxAttempts`，耗尽 → BLOCKED + replan 分级）；验证里任何非零 exit 都是 `fail` → `FAIL` → NEEDS_FIX。真实世界里相当一部分失败与候选无关：订阅配额窗口耗尽（lane B 的 app-server 推送 `account/rateLimits/updated`）、登录过期、应用退出 / 机器休眠带走子进程、harness 在首轮之前崩溃、`axiom` CLI socket 不可达、验证工具缺失、flaky 测试。流水线自己用 `.axiom-work/jev/known-environmental.txt` 处理的就是这类问题，产品里没有对应物。
**决定**：
1. **Attempt 侧**：结算增加类别 `interrupted`（与 FAILED / STOPPED / ABANDONED 并列；投影到 Orca 既有 outcome，不改内核枚举，Axiom 侧在 `attempt_bindings` / 审计记 `settlement.kind`）。判定规则确定性，满足任一即是：内核 `exited` 且退出发生在首个 Worker 输出或首条 `axiom attempt` 动词之前；退出原因是应用自身退出或 runtime epoch 变化（重启恢复路径）；harness 的结构化事件给出配额 / 认证类错误（lane B：`account/rateLimits/updated` 的耗尽状态、认证失败通知；TUI 通道：RulesEngine 对尾部输出的有界匹配）。`interrupted` 不计入 `maxAttempts`，不触发 NEEDS_FIX / replan 分级；按退避重排（默认 1 / 5 / 15 分钟，配额类按 harness 给出的重置时间）；同一 Task 连续 `interrupted` ≥ N（默认 3）→ 待处理项 + Task `BLOCKED(environment)`（可人工恢复）。Supervisor（D60）的分类只是输入，仍只建议。
2. **验证侧**：每项 check 的结果枚举增加 `environmental`（工具缺失、`setupCommands` 失败、超时、服务 / 容器不可达、配额）；verdict 规则：有 `environmental` 且无 `fail` → `INCONCLUSIVE(environment)`，直接路由到人（不进 Reviewer——Reviewer 无法判断环境），修好后同一 Candidate 重跑（新 VerificationRun，claimCount 递增，旧证据保留）。
3. **flaky 规则**：`fail` 的 check 若命中 policy `verificationRules.retryOnce`（默认对测试类命令开启、对 lint / typecheck / build 关闭）→ 同一 worktree 确定性重跑一次；两次结果都写进 verdictDetail；二次 `pass` → 该 check 记 `inconclusive(flaky)`，整体按 D65 规则走 INCONCLUSIVE 而非 FAIL；仍 `fail` → `fail`。隔离名单由人经 policy 维护（`knownFlaky: string[]` 模式，命中即 `inconclusive(known_flaky)` 并审计），系统不自动加名单；flaky 事实进记分卡（DEF-9）与 Lesson 候选（DEF-17）。
4. 不变的：deterministic `fail` 仍不可被任何 LLM 推翻；`environmental` / `interrupted` 的判定全部是规则或 harness 结构化事件，DecisionEngine 不参与定性。
**理由**：把环境噪声从候选质量里分离，重试预算与 replan 分级才有意义；流水线的 known-environmental 经验证明这类失败频繁且与候选无关。
**后果**：M3-02（check 结果枚举、verdict 规则、`retryOnce` / `knownFlaky` 键 → D65 修订）、M3-06（分类输入）、M2-08 reconcile 的结算路径（`interrupted` 与退避）、术语表 §4.6 / §4.8 新枚举、记分卡指标加 `interrupted` 与 flaky 率；DEF-20 ①（等人停表）以本条的 `interrupted` 为可选形态之一。
**取代规则**：批准后以修订行记录；若内核枚举需要改动，另起内核 Decision（D56 流程）。
- **批准（2026-10-23，Henry："批准D68，可以按照计划继续"）**：按上文生效，不改内核枚举。验证侧（第 2、3 条：check 结果 `environmental`、`INCONCLUSIVE(environment)` 直接路由到人、`retryOnce` / `knownFlaky`）随 M3-02 实施；Attempt 侧（第 1 条：`interrupted` 结算类别与退避）随 M3-06 与 M2-08 的结算路径实施；术语表 §4.6 / §4.8 的新枚举随各自的 Task 更新。

**修订（2026-10-26，路线复审 A；Henry 2026-10-26："同意你的建议，ABC可以按照你的建议修正"）**：`interrupted` 只用于第 1 条列出的环境性原因（出结果前退出、epoch 变化、配额 / 认证）。超时、超预算、停滞（进程存活但连续 N 分钟无输出）是工作性失败：结算为 FAILED，`reason` 分别为 `timeout` / `budget_exhausted` / `stalled`，计入 `maxAttempts`，按 D64 从集成基线重试，超时证据（最后输出摘录、用量）进下一次 Attempt 的失败证据段；Mission 预算耗尽仍是调度器的 `BLOCKED(budget)`。无界面 Worker 退出时的分类不变（M3-08）。

**修订（2026-11-09，D88；Henry："同意"）**：① 第 1 条的 `interrupted`——判定以结构化字段为主、文本匹配兜底，失败原因按六类记（`usage_limit | provider_error | transport_error | permission_error | validation_error | unknown` + 是否可重试 + 重置时间）；退避之外加账号级冷却（重置时间之前不往该账号派新 Attempt）；后继不再一律从头重来，按 D88 第 2 条的表从保全快照接着做（探测通过后可恢复原 harness 会话）。不计入 `maxAttempts`、连续三次 → `BLOCKED(environment)` 不变。② 2026-10-26 修订行的"按 D64 从集成基线重试"改为：监工停止（`timeout` / `budget_exhausted` / `stalled`）仍结算为 FAILED、计入 `maxAttempts`，但停之前保全、后继从快照接着做并标"轨迹可疑，先复核"；停滞默认 `observe`（D88 第 9 条）。

## D69 · 依赖阈值 `VERIFIED` 的下游基线与失效规则 — ACCEPTED（修订版：V1 只支持 INTEGRATED；Henry 2026-10-25："按建议"；验证者 2026-10-21 提议）

**背景**：`mission_task_edges.readiness_threshold` 允许 `VERIFIED`（上游验证通过即放行下游），但 attempt-launcher 一律从集成基线建分支（D51 / §12.1）——下游 Worker 的树里没有上游的改动，等于在旧代码上干活；上游候选之后集成 CONFLICT 被 SUPERSEDED 时，下游没有任何失效机制。
**决定（提议）**：
1. **语义**：下游 Attempt 的基线 = 集成基线 + 按拓扑序合入每个"已 VERIFIED 未 INTEGRATED"的直接上游 Candidate（Control Plane 在 Attempt 分支上 `merge --no-ff`；冲突 → 该下游 Task `BLOCKED(base_conflict)` 等上游先集成，不启动 Worker）；`attempt_bindings` 记 `baseCandidates[]`，AgentSpec / ContextPackage 注明"基于候选 X"。
2. **失效**：基线里的任一 Candidate 被 SUPERSEDED（上游 NEEDS_FIX / 冲突 / 取消）→ 下游 RUNNING 的 Attempt 停止并结算 `NEEDS_FIX(base_superseded)`（不计 `maxAttempts`，证据 = 被取代的候选与原因）；下游已提交的候选 SUPERSEDED、VerificationRun CANCELED；重新就绪后从新基线重来（D64 的 FAILED 路径）。
3. **scope**：下游候选的 scope diff 用 D64 修订提议的三点 diff，merge-base 自动越过合入的上游候选。
4. **过渡规则（M4 实现 1–2 之前）**：提案校验对 `VERIFIED` 边给 `threshold_not_supported` 警告；Scheduler 对 `VERIFIED` 边按 `INTEGRATED` 判就绪并审计 `readiness.threshold_downgraded`——宁可慢，不让下游在缺上游改动的树上干活。
**理由**：放宽阈值的目的是并行，但并行的前提是下游真的拿到上游的产物；没有失效规则的叠加会把被取代的改动带进集成树。
**后果**：M3-04 实现过渡规则 4 与 D64 三点 diff；M4 集成基线实现 1–3；术语表 §4.3 / §4.6 补 `base_conflict` / `base_superseded`；DEF-20 ② 的 scope 重叠校验对叠加基线同样生效。
**取代规则**：M4 批准完整规则时以修订行撤销过渡规则。

**修订（2026-10-25，已批准：Henry "按建议"，`claude/fix-plan-v1.md` ③）——V1 只支持 `INTEGRATED` 依赖**：上面的过渡规则（第 4 条）没有随 M3-04 落地（代码里没有 `threshold_downgraded`，`task-readiness.ts` 仍对 `VERIFIED` 边放行），现改为 V1 的正式规则并在入口处落实：① 提案校验对 `VERIFIED` 边报错 `threshold_not_supported`（error，不是 warning），Planner 契约写明 V1 只用 `INTEGRATED`——批准的计划与实际行为一致，不做静默改写；② `policy.update` 拒绝把默认阈值设为 `VERIFIED`；③ `task-readiness.ts` 只认 `INTEGRATED`，已存的 `VERIFIED` 边自然按 `INTEGRATED` 处理，不需要迁移；④ 枚举保留（存量数据与 V2）。决定 1–3（叠加上游候选的基线、`base_conflict`、`base_superseded` 失效）登记 DEF-30，触发点 = V2 多候选批次或竞争 Attempt（DEF-23）。理由：它是并行度优化，V1 的 12 条标准都不需要（"≥3 个 Task 并行"用互不依赖的根 Task 满足），而完整规则是 M4 里成本最高的部分之一。实施：M3-04c（取代 M3-04b 行里的"D69 过渡规则"）。

## D70 · Mission 状态机补全：收尾回退、交付拒绝与 PAUSED 语义 — ACCEPTED（Henry 2026-10-25："按建议"；验证者 2026-10-21 提议；补充见修订行）

**背景**：§6.1 只有 `FINALIZING → READY_FOR_APPROVAL → COMPLETED` 的前进转换；§12.3 的漂移冲突与最终回归失败要生成 FIX_TASK，但 Scheduler 只在 `EXECUTING` 做 admission；交付 Approval 被 DENIED、FINALIZING 之后目标分支再次移动（TOCTOU）都没有定义；`PAUSED` 只说"可恢复到前一状态"。
**决定（提议）**：
1. `FINALIZING → EXECUTING`：漂移合并 CONFLICT 或最终回归 FAILED 产生 FIX_TASK / NEEDS_FIX 时回到 EXECUTING（审计 `mission.finalizing_reopened{reason}`）；required Task 再次全部 INTEGRATED 后重新进入 FINALIZING，漂移与回归重做。
2. `READY_FOR_APPROVAL → FINALIZING`：交付动作执行前校验目标分支 HEAD == FINALIZING 时合入的 HEAD（记在 CompletionReport 草稿），不等则回 FINALIZING 重做；交付 Approval 的 `inputs_hash` 含该 HEAD，目标分支一动 Approval 自动失效。
3. 交付 Approval DENIED → `BLOCKED(delivery_denied)`，待处理项要求人选择：修改后重交（回 EXECUTING，走 Goal / plan 调整）或 CANCELED；EXPIRED → 重新请求，不自动交付。
4. `PAUSED` 语义：停止新 admission 与新 VerificationRun 领取；运行中的 Attempt 按 policy `pauseMode: drain | stop`（默认 `drain`：让它们跑完并提交，提交后的验证排队不领取；`stop`：停止 Attempt 并按 D68 `interrupted` 结算）；集成不启动新批次，进行中的批次跑完；暂停期间 Mission / Task 的 wall-clock 预算与 Approval 过期停表（与 DEF-20 ① 同一机制），记录 `pausedAt / resumedAt`；恢复回到 `previous_status` 并重算就绪。
**理由**：没有回头路的收尾状态在真实仓库上必然撞到（用户在 Mission 期间会继续提交）；PAUSED 不定义就会出现"暂停了还在动"。
**后果**：§6.1 表补四行；M4 实现 1–3，4 与 DEF-20 ① 同做；术语表 §4.1 加 `delivery_denied`、`pauseMode`。
**取代规则**：以修订行记录。

**修订（2026-10-25，已批准：Henry "按建议"，`claude/fix-plan-v1.md` ②-3）**：① 决定 1 的"产生 FIX_TASK / NEEDS_FIX"按 D79 理解——漂移合并冲突与最终全量回归失败没有肇事候选，用 FIX_TASK（由 Control Plane 直接建）；批次级失败回原 Task。② Task 解除 BLOCKED 按原因：Question 答复后，Attempt 仍活着回 `RUNNING`，已结束回 `READY` 起新 Attempt、答复进强制上下文（M3-04b）；`retry_budget_exhausted` → 人选"经 Approval 加预算 → `READY`"或取消；`approval_denied`（D79）→ 人选重做（`NEEDS_FIX`）或取消；其余原因一律回 `READY`，不回 `RUNNING`（旧 Attempt 不保证还在）。GLOSSARY §4.1 / §4.4 与 ARCHITECTURE §6.1 / §6.3 补这些转换。

## D71 · V1 前端信息架构：对话优先的 Mission，建在 Orca 现成的入口与外壳上 — ACCEPTED（Henry 2026-10-22：简化版 sample "作为 v1 完全没有问题"；"很多东西，我们可以在 orca 的基础上面去修改……避免了我们在 v1 前面重复造轮子"；"我同意"）

**背景**：2026-10-21 / 22 的多项目信息架构 sample（12 块画板）偏复杂；Henry 要求从用户打开软件开始重新梳理，并提出 Cowork 式的简化：描述项目 → 创建 → 进入对话窗口，侧边栏与状态栏复用 Orca，项目名旁的 ⋯ 进入详情页，右上角通知数字悬停显示任务清单（进度、产出、本次用到）。简化版 sample（Design 画布"Axiom 简化版 Sample"：新建项目、开始：确认目标与计划、执行中）被认可为 V1 形态。随后对照了 Orca 的实际入口：Add project 只问项目在哪儿（Browse folder / SSH 主机 / Clone from URL / Create new project）；New workspace 卡片是项目、名称或 issue / PR 链接、agent、备注与 setup 选项，没有描述任务的框，任务在 agent 的终端里交代。既有原则：AGENTS.md 的 Execution Kernel Boundary 与"先复用或泛化既有实现"；`claude/ui-reuse-map-v1.md` 的 19 个 Orca 现成件与 §2 要改写或隐藏的模式；D55 第 3、4 条（V1 内核照常复用，UI 壳排在替换顺序最后）。
**决定**：
1. **入口**：项目 = Orca 项目（一个文件夹 / 仓库），用 Orca 的 Add project 原样添加。Mission 从 Orca 新建工作区卡片的 **Mission 模式**发起：同一张卡上选项目（Add project 仍在项目选择器里），加目标输入（要做成什么、怎样算完成、不做什么）与资料附件，agent 默认"自动分配"；提交调用 `axiom.mission.create`，不创建 worktree、不启动 agent。卡片的 issue / PR 来源框留给 V2 的"从 issue 生成目标草稿"（DEF-22 ④）。Orca 原有的普通工作区模式保留，用于 Mission 之外的手工工作。
2. **Mission 对话**：每个 Mission 是项目下的一条对话，用 Orca 的 native chat 组件渲染。对话里只有两类发言：Control Plane 发布的**卡片**（目标确认、澄清问题、计划、审批、验证结果、"你不在时"摘要、完成报告），以及一个**主助手**（界面名"Axiom"）。主助手不持有状态：每轮从 Control Plane 当前状态构建上下文（不是不断增长的对话历史），只读作答（DEF-10 ④"问这个 Mission"）；它起草的改动（改目标、调计划、追加 Task）只能以提案卡出现，经 Control Plane 的 schema 与 policy 校验、人在卡片上确认后才生效。Worker 从不在对话里发言，Worker 的 transcript 在 Task 详情与 Workbench 里只读查看。
3. **权威动作只在卡片上**：批准计划、回答问题、通过或退回审阅、批准 Approval、交付，都是卡片按钮发出的 Control Plane 命令（带精确对象 id）；在输入框里打字不构成授权。
4. **外壳复用 Orca**：侧边栏（项目 → Mission 行，沿用 Orca 的状态点与未读加粗，状态词汇按 DEF-22 ⑰）、状态栏（provider 用量）、通知与注意力模型、活动流、"等你"看板、Getting started 清单（加"创建第一个 Mission"）、设置与凭据存储。项目名旁的 ⋯ 菜单进入 Mission 详情页：计划与 DAG、Tasks、改动与证据、决策与审批、项目资料、项目设置、在 Workbench 打开。右上角通知数字悬停显示面板：等你处理、进度（按里程碑）、产出、本次用到（文件夹、资料、agent、skills、权限、用量）。M1-09 / M2-10 已有的 Mission 页面（`src/renderer/src/components/missions/`）改作这些详情页或并入卡片，`MissionCreateDialog` 由 Mission 模式取代。
5. **实现方式**：在 Orca 原组件上加模式或插槽，不复制出第二个侧边栏、新建卡片或聊天视图。Orca 组件的含义按复用图 §2 改写或隐藏：Done 不等于完成；Mission worktree 里的 AI commit / PR、重启与续接按钮改走 Control Plane 或隐藏；native chat 的输入对 Mission 管理的会话不直接发话（DEF-22 ①）。
6. **范围与顺序**：V1 按单项目验收，数据模型与路由按"项目 → Mission"组织（DEF-22 ⑯ 不变）；多项目首页与跨项目 Fleet 是 V2。实现排在 D72 的基线重置之后，以新版 Orca 的组件为底。
**理由**：Orca 已有成熟的项目管理、注意力模型和结构化聊天；Axiom 的差异在 Control Plane（计划、验证、集成、审批、证据），不在外壳。对话加卡片让人只在需要决定时被打扰，同时保持"LLM 提议，Control Plane 校验与持久化"。
**不变量对照**：不变量 1、5（主助手只提议，卡片命令经 Control Plane API）；6（对话记录不是权威状态，不另建状态库，对话由 Control Plane 事件重建）；11、12（完成与高风险动作仍靠证据与精确 Approval）。主助手没有持久状态、不负责调度、随时可重启，不构成 Master Agent；对话里只有 Control Plane 卡片和一个主助手，Worker 不进对话，"不是多 Agent 聊天室"仍然成立。
**后果**：AGENTS.md "UI and Product Experience"、`docs/ARCHITECTURE.md` §15、章程 Objective 9 改为"主视图是 Mission 对话"（本次一并修改）；DEF-22 ⑰ 的细节按本条在 M3-09 brief 落；M3-09 改为先做入口、对话、侧边栏 Mission 行、⋯ 详情页与右上角面板，原验证面板的内容成为验证结果卡与 Task 详情页，范围扩大，brief 定稿时拆分并重估；设计参考为 Design 画布"Axiom 简化版 Sample"，旧的"Axiom 前端信息架构 Sample"留作详情页参考。
**取代规则**：以修订行记录；改变"权威动作只在卡片上"或"Worker 不进对话"需要新的 Decision。
**修订（2026-10-22，实机走查；Henry："我同意，因为我觉得其实很多的东西都可以先复用，因为重复造轮子不符合我们目前的情况，所以我们可以先用 orca 目前的 UI 设计"）**：V1 的 UI 先用 Orca 现有的设计。按 `claude/ui-hands-on-review-v1.md` 把界面分为原样、微调、改造、改含义、藏五类：外壳与执行视图（Add project、侧边栏、状态栏用量、通知、搜索、diff、源码管理、文件浏览、会话历史、设置框架、Getting started）原样或微调；新建工作区卡片（Mission 模式）、native chat（Mission 对话与卡片）、侧边栏行 / Agent Dashboard / Workspace board（数据源与按 stage 着色）改造；Done 的绿色、审批卡语义、全局 Yolo / Manual、Mission worktree 的写操作改含义；Orchestration、Tasks、Automations、Mobile 在 V1 主导航里藏起来。新写的只限 Orca 没有的内容组件（Mission 模式字段、Control Plane 卡片的内容、数据接线）。具体落点：⋯ 菜单加在现有的 Project actions 菜单里；右上角面板 = 徽标悬停看摘要 + 右侧栏新增 Mission 标签页；Mission 对话里的审批卡不占输入框；会话历史在 Mission 视图默认只看本 Mission；Mission worktree 不走模型生成分支名（D6a）。UPSTREAM-3 之后按新版 Orca 再走查一次，更新分类。
**修订二（2026-10-22；Henry："现在创建项目和 mission 之后显示的还是 TUI，我们是否可以强制使用 chat ui？"）**：Mission 相关的界面一律用聊天界面，不出现 TUI。① 新建项目后不自动打开终端，落到新建 Mission（Mission 模式卡片）；新建 Mission 后落到 Mission 对话。② Attempt（Planner / Worker / Reviewer）的过程在 Task 详情与 Workbench 里用 native chat 只读显示；原始终端输出只作为诊断入口放在更多菜单里，不作主视图。③ 执行通道沿用 D58：TUI 通道（C）不用于 Mission，B（结构化）首选、A（`codex exec --json`）后备，两者都是事件流，可以按聊天渲染（A 需要一层事件到聊天条目的转换）；B 在 M3-08 落地（D63），上游重写的结构化发送（`sendAgentTurn`）随 UPSTREAM-3 进来。④ 只有带结构化通道的 harness 组合能承担 Mission 的角色：fork 基线里是 Codex 与 Claude，UPSTREAM-3 之后上游还支持 OpenCode、Antigravity 等的聊天；D57 认证证据按此采集。⑤ Orca 的聊天开关（fork 基线在 Settings › Experimental：Chat UI、Default view、结构化运行时，出厂都关）在 Axiom 默认打开并去掉 experimental 标记；Workbench 里的手工会话默认用聊天，仍可选终端（没有聊天通道的 agent、需要 shell 的场景）。

## D72 · V1 前一次性基线重置：恢复开发后先全量合并 upstream/main（UPSTREAM-3），之后回到 D56 — ACCEPTED（Henry 2026-10-22："我同意"）

**背景**：D19 把基线冻结在 `3eb1adec2`（2026-09-26）；D56 只摘取安全、平台与 provider 修复，当时判断整体合并已不现实；UPSTREAM-2 分诊（2026-10-20）的全量合并只读模拟是 254 个文件、868 个冲突块，并把"是否做一次基线重置（D56 修订）"留给 Henry。D71 让 V1 UI 建在 Orca 的现成件上，而上游自 fork 点以来（截至 2026-10-22 `66e50e22cc`，3,835 个提交）改得最多的正是这些部分：native chat 从 418 个文件增至 821 个（Claude、OpenCode、Antigravity 等能以聊天方式运行；新建工作区与默认 agent 可选聊天或 CLI，#31189、#31590）；侧边栏新增 205、修改 428、删除 50 个文件（从提交看，是改为主进程推送的数据源，桌面与手机共用，新实现仍在开关后面）；新建工作区目录 60 个文件，状态栏 146 个。Axiom 在这些目录的改动很小（侧边栏 59 个文件约 500 行，其余个位数）。2026-10-22 刷新的只读模拟（`git merge-tree 3eb1adec2 main upstream/main`，legacy 模式，不跟踪改名）：**303 个文件文本冲突、999 个冲突块**，其中 470 块在 6 个 i18n locale JSON；另有 91 个"Axiom 改过、上游删除"和 13 个"Axiom 改过、上游改名"的文件（明细见 `UPSTREAM_SYNC.md`）。两处内核接缝要语义处理：① schema 编号冲突——上游 `migrate-v43.ts`（`e42c0b3630`，#24230）把存储的 `session:<id>` 地址改写为 `orca_session_id:<id>`（上游 `SCHEMA_VERSION = 43`），Axiom 的 v43–v45 是 Axiom side tables、`agent_specs.spec` / `mission_policies.routing`、`verification_runs` 的列（`SCHEMA_VERSION = 45`）；② D14 的合成 session party 在 `src/main/axiom/execution/mission-caller.ts` 硬编码 `session:` 前缀。
**决定**：
1. Henry 说"继续"后第一件事是 **UPSTREAM-3：全量合并 upstream/main**，在 M3-02 之前完成；合并目标是开工当天 `git fetch --no-tags upstream main` 的头，SHA 记入 `UPSTREAM_SYNC.md`。
2. 分工沿用 UPSTREAM-1 / 2：合并与提交由验证者经宿主 launcher 在独立分支上执行（Codex 沙盒不能写 `.git`），冲突由 Worker 在工作树里解决；依赖变更（`package.json` / `pnpm-lock.yaml`、Electron / Node）由验证者在宿主安装；分支验证通过后才推进 main。
3. 冲突处置：i18n 机械合并；M0 的品牌、网络出口、已删除的树（`cloud/`、原生发布工作流）与遥测移除按原处置重新施加，上游新增的端点由 vendor-egress 棘轮与冷启动出口捕获拦下，按 M0 规则处置；"Axiom 改过、上游删除"的文件逐个判定（多为上游重构移走，改动跟到新位置）；Axiom 的内核接缝（§4b 拦截点、M2-01 service-only seam、D14 合成 session party）按上游新结构语义移植。
4. schema：Axiom 的迁移改号到上游之后，再加一个按结构探测的补齐步骤，让已经到 Axiom v45 的库也执行上游 v43 的地址改写；Axiom 代码改用内核的会话地址 helper，不再硬编码前缀。开发库与 e2e 库都走这条迁移路径，不手改持久化状态。
5. 验证：完整门禁与全量 suite；M0 网络隔离（棘轮、冷启动出口捕获、打包产物 egress 金丝雀）；M1 / M2 出口 e2e 与宿主 e2e（submit / launch）在新底子上重跑；真实 Codex Planner smoke 一次。
6. 新基线：合并完成后打 tag `axiom-base-2`（等于合并目标的上游提交），只显式推送这一个 tag；`orca-mapping.md` 的基线与路径引用、UI 复用图的组件清单按新底子复核。
7. 之后回到 D56：只摘取安全、平台、provider 修复，直到 V1 发布；是否冻结仍由 DEF-7 决定。
**理由**：Axiom 还没在侧边栏、新建卡片、native chat 这几块动手，现在合并冲突最少；等 M3 在旧底子上改完再合，冲突会成倍增加，实际上等于放弃上游的这些改进。内核同理：M3-02 起的代码直接写在新底子上，不必日后再移植。
**代价与风险**：粗估 2–4 天（10-20 估 1–2 天时只有 254 个冲突文件，且没算 schema 编号与会话地址两处），M3 相应推迟；上游新功能会扩大产品面（新 provider、远程服务器、手机配对等），按 M0 规则保持关闭或隐藏。若内核接缝的语义移植超过 1 天仍不能通过 M1 / M2 出口 e2e，停下来报告，由 Henry 决定继续还是放弃这次重置（main 不动，回到 D56 现状）。
**后果**：D19 与 D56 各加一行修订指向本条；DEF-7 的"冻结前一次性合入清单"缩小为重置之后的增量；`docs/plans/M3.md` 的下一步改为 UPSTREAM-3 → M3-02；`UPSTREAM_SYNC.md` 记 2026-10-22 的模拟数据与计划。
**取代规则**：以修订行记录。

## D73 · Worker 认证跟随上游：Attempt 授权改用宿主核实的调用方身份，不再用 dispatch capability — ACCEPTED（Henry 2026-10-22："D73 B、D74 B"；验证者提议，UPSTREAM-3 attempt 1 的 B1）

**背景**：上游 `9afd1101ff`（#23994，2026-09-30）删掉了 per-Dispatch capability：不再铸造、preamble 不再打印 `--dispatch-capability`，`RpcRequest` / `RpcContext` 去掉 `orchestrationCapability`，DB 去掉 `verifyDispatchCapability` / `revokeDispatchCapability`，`prepareStartingWorkerAuthority` 不再返回令牌（CLI 仍接受并转发旧旗标，给老宿主用）。上游的理由：令牌只存在于 agent 的对话里——`/clear` 或上下文压缩后就丢了，而且随提示词发给模型 provider、留在会话记录里。替代做法是宿主核实"确切的 worker 进程"：按调用方终端 / pane / Orca session（session id 由宿主注入环境，不接受命令行指定）找到它的 Dispatch，比对 `process_incarnation`；来自另一个编排方（Run 协调者或别的 Dispatch 的 worker）终端的报告一律拒绝；`stopping` 中的 worker 不能报告（`worker-report-admission.ts` 一条规则，本地和远端共用）。D11 原文是"复用 Orca 的 `--dispatch-capability` 校验（`hasLifecycleAuthority` + capability hash + `consumer_generation` 栅栏 + `mutation_receipts` 幂等）"。合并后 Axiom 的 `resolveAttemptSender`、Attempt launcher（把令牌放进 ContextPackage / preamble）、`axiom.attempt.*` RPC 失去依据：`tc:node` 53 个错误、聚焦测试 131 个失败，全部来自这一处。Worker 没有复活上游删掉的子系统，也没有用一律放行的假校验顶替，而是停下来报告（`.axiom-work/reports/UPSTREAM-3-1.md` B1）。
**选项**：
- A：Axiom 自建 per-Attempt 能力令牌（Axiom 表里存 hash，Attempt preamble 打印，CLI 用旧 wire 字段或 Axiom 信封带回，Axiom RPC 校验，保留 pane / 进程 / 重放约束）。语义与 D11 原文一致，移植面小；但等于在 Axiom 里重建上游刻意删掉的机制：令牌进提示词和会话记录（与"秘密不进提示词、日志、Artifact"冲突），Worker `/clear` 或压缩后就丢了身份，每次同步上游都要维护这条平行链路。
- B（建议）：Attempt 授权改用宿主核实的调用方身份——`orchestrationCallerIdentity` 给出的终端 / pane / Orca session，加上游同一条 worker 报告规则（不在 `stopping`；记录了 `process_incarnation` 的必须是当前进程，否则是该 Dispatch 的消息发送方）和另一编排方栅栏。Axiom 自己的检查全部保留：Attempt ↔ Dispatch 绑定、`stale_dispatch`（更新的 Attempt 拥有 Task）、`hasLifecycleAuthority`（assignee）、Mission / Task / Run 一致、`mutation_receipts` 幂等、结算后只允许读回同一 Submission（重放按同一 pane + 进程代次核实）。Attempt preamble 与 ContextPackage 不再含令牌。
**决定**：B。
1. `resolveAttemptSender` 用上述身份校验替换 `verifyDispatchCapability`；`axiom.attempt.*`、Planner、消息、子任务路径去掉 `orchestrationCapability`；Attempt launcher 不再生成或注入令牌。
2. 测试把"capability 铸造 / 校验 / 吊销"改写为身份上的等价情形：另一个 Attempt 的进程、同一 pane 里换了进程（代次不同）、另一编排方的终端、`stopping` 中的 worker、旧 Attempt（stale）、结算后的重放，均被拒绝；合法 Worker 的 submit / ask / blocked / request-subtask 被接受且幂等。
3. 结构化 Worker（M3-08 通道 B）用同一套 session 身份。
4. 残余风险：伪造环境变量（终端句柄 / pane key / session id）的 Worker 能冒充另一个仍在运行的 Worker。旧令牌同样挡不住有本机用户权限、能读别人会话记录的恶意进程；V1 的边界仍是沙盒、文件范围检查、独立验证与串行集成。加固项（按 socket 对端进程归属核实调用方）登记为 DEF-25，V1 不做。
**理由**：上游删令牌的理由在 Axiom 同样成立；B 不把秘密放进提示词，Worker `/clear` 或压缩后身份不丢，Axiom 继续复用内核的认证而不是维护第二套——这正是 D11 当初"避免第二套认证"的本意。
**后果**：D11 加修订行（"复用 Orca dispatch capability"改为"复用宿主核实的 worker 身份"）；`docs/reference/orca-mapping.md` 的 D14 / D15 / §4b 段落按新身份模型复核；UPSTREAM-3 的 B1 移植按本条写进后续 attempt。
**取代规则**：以修订行记录。

## D74 · 基线重置后的 vendor-egress 基线：发版代码按 M0 规则清掉，上游新增的测试样本与来源链接按新底子一次性入账 — ACCEPTED（Henry 2026-10-22："D73 B、D74 B"；验证者提议，UPSTREAM-3 attempt 1 之后）

**背景**：vendor-egress 棘轮（M0-01，`config/scripts/check-vendor-egress-ratchet.mjs`）的基线在 fork 点初始化——上游已有的身份 / 端点引用全部入账——之后只能缩小。全量合并后棘轮报 121 个新 pair、15 个计数增长。验证者修好 i18n 目录里的两处后：23 个在发版代码（launchd / daemon 标签 `com.stablyai…`、iTunes / GitHub 更新源、Windows 管理员模式的文档链接、发布脚本要求的 PostHog key、`skill-freshness` 的 `stablyai/orca`、注释里引用的上游 issue 等）；109 个在上游新增的测试与 fixture（把 `stablyai/orca` 当示例仓库，App Store / GitHub API 响应样本）和来源链接（`config/reliability-gates.jsonc` 里指向上游 PR 的 15 处、`ci-shard-timings.md`）；另有 `@stablyai/playwright-test` 这样的依赖包名。
**选项**：
- A：全部清掉。测试样本改成中性值（如 `acme/widgets`），来源链接改写或删除。符合"只能缩小"的原文；代价是上游测试与 Axiom 分叉（以后按 D56 摘取上游修复时这些行会冲突），改写来源链接等于改动证据记录。
- B（建议）：发版代码按 M0 规则清掉（身份 → D21，端点 → `PRODUCT_EGRESS_POLICY` / 删除，遥测 → 删除），由 UPSTREAM-3 attempt 2 做；上游新增的测试 / fixture 样本、来源链接、npm scope 包名，在新底子上一次性入账，与 M0-01 在 fork 点初始化基线同一做法，之后基线仍只能缩小。入账范围按路径规则确定（`.test.` / `.spec.` / fixture / `reliability-gates.jsonc` / `ci-shard-timings.md` / 依赖包名所在行），由验证者在 UPSTREAM-3 的合入里重写基线文件，前后数量与清单记进 `UPSTREAM_SYNC.md`。
**决定**：B。
**理由**：棘轮管的是"产品不向原厂发请求、不冒用原厂身份"。测试样本和来源链接不发请求；M0 对 fork 点的同类引用也是入账，而不是清除。
**后果**：棘轮脚本不改；UPSTREAM-3 合入提交里的基线文件变更单独说明；以后再做全量合并时按同一规则处理。
- **执行说明（2026-10-22，验证者）**：入账范围另加 `config/patches/`——上游第三方补丁在它加进去的代码里引用上游 issue；改补丁会改变 pnpm 的 patch hash，锁文件随之失配（attempt 2 实际撞到：Worker 把 `ws@8.22.0.patch` 里的 `stablyai/orca#23398` 改成中性写法，之后沙盒里每个 `pnpm run` 都先触发自动安装、清空了根 `node_modules`）。这处引用按来源链接入账，补丁保持上游原样。一次性重建由 `.axiom-work/scripts/upstream3-egress-rebaseline.py` 执行：基线 430 对 → 468 对，入账 87 对（清单 `.axiom-work/reports/UPSTREAM-3-egress-rebaseline.md`），45 对随引用消失而缩小或删除；发版代码剩余 0 对。
**取代规则**：以修订行记录。

## D75 · V1 只做桌面：手机伴侣（mobile web bundle、配对、relay / push）保持休眠、不删；手机端放到后续版本，必做 — ACCEPTED（Henry 2026-10-22："Sure, I'm agree with you recommendation of mobile feature, I feel like we must do mobile in the future."）

**背景**：仓库里的"手机"有两层。① 原生 iOS / Android App：D33a 已删掉原生发布工作流，Axiom 不构建、不发布。② 桌面内嵌的手机伴侣：打包时把 `mobile/` 构建出的 mobile web bundle（`out/mobile-web`）装进桌面应用，配对后由桌面把这个网页版界面提供给手机浏览器，手机不需要装 App。配对有两条路：经 Orca 云端 relay / push（egress 策略 `cloudAuth: null`、`pushGatewayOrigin: null` 已关闭，`cloud/` 已删），或同一局域网直连（目前仍可用）。D33a 把 `mobile/` 留在 vendor-egress 棘轮与 CI 里，前提正是"mobile web bundle 随桌面交付"；D71 已把 Mobile 从 V1 主导航藏起来。UPSTREAM-3 带来大量手机相关改动（`mobile/pnpm-lock.yaml` 改了 4,760 行，attempt 2 验证里约 40 个 mobile-web-app 测试文件失败）。Henry 的判断：做手机功能就需要手机 App 一起支持，V1 不做；手机端以后一定要做。
**决定**：
1. V1 只交付桌面，手机伴侣保持休眠：隐藏所有配对入口（含 Settings 里的 Mobile 页与配对二维码）；桌面打包不再内嵌 mobile web bundle（`config/electron-builder.config.cjs` 去掉 `out/mobile-web/**` 及其打包断言，构建流程不再生成它）；relay / push 继续由 egress 策略关闭；局域网配对随入口一起停用。
2. 不删代码：`mobile/` 与桌面侧配对 / relay / push 代码留在仓库、不改动——删掉几千个上游文件会让以后每次同步上游都冲突，也让恢复变难。
3. 门禁：`mobile/` 不再随桌面交付，D33a 把它留在棘轮与 CI 的理由随之消失——vendor-egress 棘轮把 `mobile/**` 作为不交付代码排除（基线相应收缩）；上游工作流文件照旧不动（PR-only，不在 fork 上跑，D45）；上游的 mobile 测试留在树里，V1 不为它们投入修复，只要求桌面构建、类型检查与 lint 通过。UPSTREAM-3 的合入验证里，mobile-web-app 类测试失败不阻塞合入（桌面门禁仍须全绿）。
4. 手机端必做，放在后续版本：登记 DEF-26（V1 发布之后、V2 规划时决定），届时决定原生 App 还是 web 伴侣、自建 relay / push（`cloud/` 已删，需要新的部署方案）、配对与认证（与 D73 的身份模型对齐），以及 Mission 在手机上的范围（看进度、批准 Approval、回答 QUESTION）。
**理由**：没有自建 relay / push，手机伴侣在互联网上本来就连不上；只剩局域网配对的半成品不值得在 V1 维护；休眠而不删把以后恢复的成本降到最低。
**后果**：取代 D33a 里"`mobile/` 随桌面交付、留在棘轮与 CI"的部分（D33a 加修订行）；实施为 UPSTREAM-3 合入之后、M3-02 之前的一个小 hygiene Task（打包配置、入口隐藏、棘轮排除 `mobile/**`、相关测试与文档）；`docs/plans/M3.md` 记一笔。
**取代规则**：恢复手机功能需新 Decision（DEF-26 触发时）。
- **修订（2026-10-22，Henry："哪怕做 app 也要等到 V3 之后等 desktop 这边都跑通了之后才能开始"）**：手机端开工时间由"V1 之后"改为 V3 之后、desktop 全部跑通之后；方向默认复用 Orca 的 App 代码（`mobile/`），relay / push 服务端自建，届时再评估是否在仓库里 fork 裁剪。DEF-26 相应改写。
- **修订（2026-10-23，D75 收尾范围，Henry："只关入口"）**：实施前查明 mobile web bundle 不止装进桌面应用（`out/mobile-web`，app.asar 解包），也装在 orcad 服务端模板里（模板随桌面打包、装到每台 SSH 主机），orcad 产物清单（`src/shared/orcad-artifacts.ts`）把它列为必需文件；按 ①③ 原文不打包、不构建，就要改 orcad 的产物契约、artifact identity 与构建脚本，正是第 2 条要避免的上游改动。改为：**① 只关入口**——所有手机配对入口（侧边栏 Axiom Mobile 按钮、View 菜单与外观设置里的显示开关及其搜索项、设置 › Mobile、启动时恢复出来的 Mobile 视图、`axiom serve` / 桌面 serve 模式 / orcad 的 `--mobile-pairing`）统一看一个开关 `MOBILE_PAIRING_AVAILABLE`（`src/shared/mobile-pairing-availability.ts`，值为 `false`）；mobile web bundle 继续随包（约 10 MB，两份），没有配对入口就没有已配对的手机，用不到它；局域网配对随入口停用。**③ 推迟**——`mobile/` 照旧构建、留在 vendor-egress 棘轮里（它仍随包交付，D33a 的理由仍成立）；不打包与棘轮排除放到下次基线重置或 DEF-26 时再做。第 2、4 条不变。实施 Task：D75-HYG。

## D76 · SUBMISSION 结算后：transcript 存档，回执之后关闭 Worker 终端（进程树随之结束）— ACCEPTED（Henry 2026-10-24 选"提交后关闭终端（推荐）"；验证者 M3-02b brief 定稿时提议）

**背景**：M3-02b 原计划二选一——Worker 仍有活着的子 agent / 子进程时拒收（`children_active`），或先停进程树再做 D4 快照。写 brief 时查实：① `axiom attempt submit` 的 CLI 本身是 agent 进程的后代，提交途中停进程树会把它一起杀掉；Orca 的 `stopLocalWorker` 还会把 dispatch 结算为 failed，提交随之被拒。② 拒收法要 CLI 上报自己的进程号（RPC 调用方身份里没有），只在 macOS / Linux 本机可用；Codex / Claude 常驻的 MCP 服务器等也是 agent 的子进程，配了 MCP 就永远交不上。③ 现状结算后 `retainWorkerTerminalResource` 保留终端，之后没有任何路径关闭它（Orca 的 worker release / retain RPC 对 Mission 管理的 Worker 一律拒绝），agent 与它启动的后台进程一直留着；agent 自己的会话文件会轮转，做过什么也留不住。
**决定**：① SUBMISSION 结算事务提交后、回执之前，Control Plane 用 Orca 的只读 `captureWorkerOutputArchive` 读取 Worker 输出（structured journal → hook 报告的 provider transcript → 终端尾部，按 Orca 的上限截取），逐个字符串再过 Axiom 的 `redactContext`，连同提交时 Worker 终端下仍存活的进程（只记可执行文件名与数量，读不到记 `unverifiable`）存为 Artifact（kind `log`、`application/json`，related = Task / Attempt / Submission，内容带这些 id）；`attempt show` 给出 `transcriptArtifactId`。存档失败只记审计，已结算的提交不受影响。② 回执交给 CLI 约 2 秒后，经 Orca 的 `releaseLocalWorker`（自身输出存档 + 关闭 agent 终端，agent 会话以 descendant sweep 结束整个进程树）释放终端，取代 M2-07 的 retain；计时器丢失（崩溃、重启）由 Attempt reconcile 对满 60 秒的 Submission 补做，缺存档时先补存档。③ 提交之后才结束的子 agent / 后台进程的未完成工作不进候选（候选 = D4 快照），由验证判定候选本身。
**理由**：存档 + 释放都复用 Orca 现成的 worker release 管线，不新增进程检查或 daemon RPC；先存档后关闭保证证据在；推迟 2 秒的做法与 Planner 停止相同（`planner-proposal.ts`）。
**后果**：提交后看不到活的 Worker 终端，只能看存档；M2-07 / M2-08 的 retain 语义、相关测试与 control-plane.md 改写；E2E 加暂停释放的接缝（`AXIOM_E2E_HOLD_WORKER_RELEASE`，只在 E2E 模式读取），已有 spec 默认暂停、专门的 spec 打开；结构化通道（M3-08）的 Worker 走同一 release。实施：M3-02b。
**取代规则**：以修订行记录。

## D77 · Worker 的执行组合显式化：AgentSpec 记录完整组合，policy 划定可用能力，DecisionEngine 在范围内选择（含 Skills 页）— ACCEPTED（Henry 2026-10-25："可以，我同意"，随 D81 批准；V1 范围按 D82；2026-10-24 同意写成提案；验证者 2026-10-24 提议）

**背景**：Worker 现在继承用户全局的 harness 配置——Orca 的 Claude 账号目录以默认目录为母本同步 skills / plugins / agents / commands、整份复制 `settings.json`（含钩子）并合并用户级 MCP（`claude-profile-provisioning.ts`），Codex 账号目录同步 `~/.codex/config.toml`（`codex-config-mirror.ts`）；一个 Attempt 实际带了哪些能力不记录。有外部副作用的插件（桌面控制、带登录态的浏览器、写 GitHub、发消息）绕过 Control Plane，验证只看 diff 也发现不了（例：LCU 把 OpenAI 的 computer-use 运行时以全局 MCP + 钩子装进 Codex / Claude Code）。同时 Jev 要按"模型 × skills"打分（Henry 2026-10-24：Worker 可能是 GLM / Kimi / MiniMax / Antigravity 等，每次项目都在打分评价），前提是每个 Attempt 的组合可追溯。
**决定（提议）**：① **执行组合** = 角色 × 模型 × harness × 接入方式 × 启用的 skills / 插件 / MCP 服务器 / 钩子（各带版本或内容 hash）× preamble 版本；每个 Attempt 在 AgentSpec 里记录 requested 与 effective（不一致记 `launch_mismatch`），内容寻址、可审计。② **不默认继承**：Worker 启动复用 Orca 现有的账号目录同步，但按允许名单过滤——只同步选中的 skills / 插件 / MCP / 钩子，凭据处理不变；不建第二套配置管理。③ **按风险分级**：只读知识类（文档查询、代码搜索、语言服务）勾选即可给 Worker；只作用于 worktree 的可用；有外部副作用的（桌面控制、带登录态的浏览器、写外部系统、凭据类）默认拒绝，启用要 policy 允许并对精确动作 Approval（与 D63 的 Worker CLI 作用域、DEF-29 一致）；钩子单独审查后才可启用；验证环境不加载任何插件。④ **policy 划范围，DecisionEngine 在范围内选**：Jev（或 RulesEngine）为 Task 排序候选组合（模型 × harness × skills），试新组合的额度只给低风险 Task、受预算约束；DecisionEngine 不能把范围外的能力加进来，置信度不能替代 Approval（D8）；Jev 不可用时回到规则。⑤ **证据驱动的统计**：组合与 skill 的表现只用确定性证据——验证 verdict、通过所需 Attempt 数、篡改 / 越界、耗时、成本（可得时）、人工审核结论、合并树回归；样本不足标"数据不足"；不按使用次数排名。⑥ **Skills 页**（复用 Orca 的 Skills 页，不新建 hub）：在已有清单（跨 agent、来源、安装 / 更新 / 删除 / 分享）上加"Mission Worker 可用"开关与风险分级、按"skill × 模型 × 角色 × Task 类型"的证据统计（含样本量）；V2 起显示 Jev 推荐，经 policy 一键采纳；"实际调用"的统计依赖 harness 报告（结构化通道落地后、或解析 D76 的 transcript 存档），V1 先按"启用"统计。
**分期**：V1——①②③ 与只读统计（M3-08：按允许名单同步 Worker 配置目录并记录 effective 组合；M3-09：Skills 页开关与统计；DEF-9 只读记分卡）；V2——④ 的 Jev 排序与推荐、harness 进化（DEF-18）、竞争 Attempt（DEF-23，同时是积累对比数据的方式）；V3——在 policy 授权内更自动地选择。冷启动靠 fixture coreset 与少量试探；订阅接入看不到 token，成本先用耗时与 Attempt 次数近似，真实成本等 DEF-8 的本地代理。
**理由**：显式记录是学习的前提——混入未记录的能力，结果无法归因到模型或 skill；副作用能力必须经 Control Plane 授权与审计；复用 Orca 的同步机制与 Skills 页，改动最小。
**后果**：AgentSpec schema 增加组合字段（additive）；M3-08 brief 加过滤同步与 effective 记录；M3-09 加 Skills 页扩展；DEF-9 / DEF-18 / DEF-23 复审以本条为前提；policy 增加允许名单与风险分级。
**取代规则**：以修订行记录。

**修订与批准（2026-10-25，已批准：Henry 2026-10-25："可以，我同意"，随 D81；V1 范围按 D82）**：V1 只做 ①②③，落在 M3-08——Axiom 启动的所有角色用 Axiom 管理的配置目录（复用 Orca 账号目录同步、按允许名单过滤、默认空、不继承用户全局安装；钩子单独审查后才可启用；验证环境不加载任何插件），每个 Attempt 在 AgentSpec 记录 requested 与 effective 的完整执行组合（skills / 插件 / MCP / 钩子各带内容 hash，不一致记 `launch_mismatch`）。Skills 页、统计与 skill 建议在 V2（DEF-38）；DEF-4 的完整 Skill Registry 在 V2。

**修订（2026-10-25，D83）**：① 的 effective 组合记在每个 Attempt 的 `attempt.started` 审计里（AgentSpec 按内容寻址、跨 Attempt 共用，不放每次的实际值）；② 的"复用 Orca 账号目录同步、按允许名单过滤"改为 D83 的方法 A（Orca 的同步做不到逐项过滤，而且会写回 `~/.codex`）。

## D78 · 人做的决定只接受桌面应用这一个调用方（V1）；Agent 会话另加一层拒绝 — ACCEPTED（Henry 2026-10-25："按建议"；验证者 2026-10-25 提议，`claude/fix-plan-v1.md` ①）

**背景**：架构复审（`claude/architecture-progress-review-v1.md` H1）核实：`axiom.plan.approve / reject`、`axiom.policy.update`、`axiom.goal.*`、`axiom.mission.*` 的状态动作、`axiom.task.create / cancel`、`axiom.message.answer / resolve` 都是 `permission: 'workspace'`；Orca 的调用方模型里本机未加戳的调用就是 owner（`rpc-caller-scope.ts`），Worker 终端里的 `axiom` CLI 正是这种调用；处理函数把出处直接写成人（`plan.approve` 用参数里的 `resolver` 记 `provenance.kind = 'user'`，`task.cancel` 与 `question-answer.ts` 写死 `actor: 'user'`）。只有 `axiom.attempt.*` 与带 `attemptId` 的 `plan.propose` 经 D73 核实调用方；`artifact.put` 的 `createdBy` / `related` 也由调用方给。结果：Worker 能回答自己的 QUESTION、批准自己的 REQUEST_SUBTASK、批准计划、改 `verificationRules`（例如清空 `testPathPatterns`），审计里都记成人做的。
**选项**：A 只拒绝认得出是 Attempt 会话的调用（身份来自注入的环境变量，bypass 姿态下清掉即可绕过——"认出是 Agent 才拒绝"不成立）；B 给 Worker 发作用域令牌（要改 Orca 的 socket 认证模型，且是 D73 否掉的路）；C 人做的决定只接受传输层盖章为 `desktop` 的调用方；D 按 socket 对端进程树核实（DEF-25，需原生代码）。
**决定**：C，加一层防误用。
1. **方法分类**（`src/main/axiom/authority/caller-authority.ts`，单测断言每个已注册的 `axiom.*` 方法都有分类）：`desktop_only` = `mission.create / plan / start / pause / resume / cancel`、`goal.propose / activate`、`plan.approve / reject`、不带 `attemptId` 的 `plan.propose`、`policy.update`、`task.create / cancel`、`message.answer / resolve`，以及此后新增的人工动作（`verification.resolve`、`approval.*`、`mission.deliver` 等）；`attempt` = `attempt.*`、带 `attemptId` 的 `plan.propose`、`artifact.put`（改为必须带 `attemptId` 并经 `resolveAttemptSender` 核实，`createdBy` 与 `related` 由宿主按该 Attempt 填）；`read` = 各 `show / list / read`。
2. **执行点**：dispatcher 在回执重放之前已调用 Axiom 的 `assertAttemptRequestAuthority`，同一处加 `assertAxiomCallerAuthority`：`desktop_only` 方法遇到 `ctx.caller?.kind !== 'desktop'`（`local-cli`、`paired-device` 或无法认定）→ `caller_not_desktop`；调用方能解析到某个 Attempt 时写 `authority.refused` 审计并挂到该 Attempt。
3. **出处由调用方推出**：不再信参数里的 `resolver` 或写死的 `'user'`；人工动作的 provenance = `{ kind: 'user', via: 'desktop' }`。Control Plane 内部动作直接调用控制器，不走 RPC。
4. **第二层（防误用，不是边界）**：调用方解析到 Axiom 的 Attempt / Planner / Reviewer 会话时，拒绝 Orca 的非 `workspace` 层级（`desktop-control`、`accounts-admin`、`settings-write`、`skills-admin`、`host-admin`、`pairing-admin`）、`agentSession.respondToApproval / respondToQuestion`，以及新建 Orca Run、起 worker 的编排方法；宿主解析不出会话的方法交给 D63 的沙盒姿态。
5. **CLI**：人工动作子命令保留，返回"请在 Axiom 应用里操作"；读命令与 Worker 动词不变。
**理由**：`RpcCallerIdentity` 由 dispatcher 按传输层盖章、从不读请求参数（`rpc-caller-identity.ts`），CLI 进程伪造不了 `desktop`；"默认拒绝、正面认定是人"不依赖 Agent 环境变量是否可信。与 D71"人的权威动作只在卡片上"一致。
**后果**：V1 的人工动作只能在应用里做——已有 UI 的：建 Mission、开始规划、开始 / 暂停 / 继续 / 取消、批准 / 拒绝计划、回答 Question、处理子任务请求；policy 编辑与取消单个 Task 的最小入口进 M3-09，Goal 修订进 M5。E2E 的人工动作改走桌面调用方（`page.evaluate(window.api.runtime.call)`，与产品 `axiom-client.ts` 同一条路），测试 provider 增 `self-approve` 场景。实施：M3-04c。"CLI 发起、应用里确认"与配对设备的人工权限登记 DEF-31（V2）；DEF-25 不变。
**取代规则**：以修订行记录；把任何 `desktop_only` 方法开放给其他调用方须新 Decision。

**修订（2026-11-13，Henry："B"）**："后果"里"取消单个 Task 的最小入口"定为——Task 页上任何还没结束的 Task 都有一个不显眼的取消入口，不限于待处理项列出 `axiom.task.cancel` 的时候（M3-09-2b-3 只做了后一种，当时把两种做法 A / B 交 Henry 定）。同一张表单、同一个确认框；能否取消仍由 Control Plane 判定，拒绝原样显示；调用方规则不变（`axiom.task.cancel` 仍是 `desktop_only`）。落在 M3-09-2b-4。

**修订（2026-11-14，Henry："同意你的最优解的建议"；验证者同日提议，`claude/decisions-pending-2026-11-14-v1.md` 第 3 项）**：规则 3（出处由调用方推出）在 V1 不按原文实现，记为收窄。规则 1、2 已经保证能到达这些处理函数的调用方只有桌面应用，规则 3 的安全目的已由它们达到；代码现状是 `plan.approve` 仍把参数里的 `resolver` 记作 actor、其余人工动作写死 `'user'`，provenance 的 schema 里没有 `via`（M3-04c 起如此，此前没有修订行记录）。"谁、经由什么批准"的记法随 M4 的 Approval 对象一起定，届时以修订行或新 Decision 记录。在那之前，provenance 里的 actor 不是经核实的身份，不得据它做任何授权判断；调用方规则（规则 1、2、4、5）不变。

## D79 · 集成失败的归属与单点 Approval：单候选批次的 CONFLICT / FAILED 都回原 Task 修复，FIX_TASK 只留给没有肇事候选的 Mission 级失败；高风险 Approval 只在批次一处 — ACCEPTED（Henry 2026-10-25："按建议"；验证者 2026-10-25 提议，`claude/fix-plan-v1.md` ②；取代 D3，D3 修订提议撤回）

**背景**：D3 让回归失败（FAILED）新建 FIX_TASK、原候选 SUPERSEDED 且不得再入队，原 Task 因此永远没有 ACTIVE 候选可集成；GLOSSARY §4.4 又写 FIX_TASK 只阻止其重新入队，两处矛盾。D3 修订提议（2026-10-21）用"FIX_TASK 以失败批次合并树为基线、PROMOTED 时把所含候选的 Task 一并 INTEGRATED"补出路。但 D5 把批次固定为一个候选：回归失败时另一方已 PROMOTED，未集成的只有当前候选，与 CONFLICT 同为"一个候选对一个基线"。另外，Task 进 `INTEGRATION_READY` 与批次 `PROMOTABLE → AWAITING_APPROVAL` 各要一次 Approval，单候选批次下批的是同一个候选；`REJECTED` 之后的去向没有定义；等批准的批次会卡住串行队列。
**决定**：
1. **批次级失败一定有肇事者，回原 Task**：(a) `CONFLICT` → 原 Task `NEEDS_FIX`；修复 Attempt 的分支由 Control Plane 准备：从当前集成基线建分支，`git merge --no-commit <旧候选>`，冲突标记留在工作区（Worker 在沙盒里不写 `.git`，合并由 Control Plane 做；快照的 `git commit` 保留第二父提交，M4 brief 核实）；证据 = 冲突文件与双方改动摘要。(b) `FAILED` → 原 Task `NEEDS_FIX`；修复 Attempt 从失败批次的合并 commit 开始（固定为 `refs/axiom/batches/<batchId>/merged`）；证据 = 失败的回归测试与输出。(c) 两者复用 M3-04 的修复循环：`resolveAttemptBaseline` 新增基线 `integration_merge`（带批次与旧候选），ContextPackage 第 7 段加集成失败证据，计入 `maxAttempts`，耗尽 → `BLOCKED(retry_budget_exhausted)`；原候选 `SUPERSEDED`，新候选重新验证、重新入队。(d) **scope**：修复需要动 Task scope 之外的文件时（回归证据里的测试文件与堆栈路径），只在"当前 PlanRevision 里已有某个 Task 被授权写"的范围内自动扩大，写进该 Attempt 的 AgentSpec `permissions.write` 并审计 `scope_extended`；超出 → QUESTION 给人。验证的 diff 检查改用候选所属 Attempt 的 AgentSpec 写范围（现为 `task.spec.scope.allowedPaths`，普通 Attempt 两者相同）。
2. **FIX_TASK 只用于没有肇事候选的 Mission 级失败**：目标分支漂移合并冲突、全部集成后的最终全量回归失败（D70 ①）；由 Control Plane 直接建（`spec.kind = fix`，MINOR_ADJUSTMENT），不捎带其他 Task 的候选，也就没有跨 Task 置 `INTEGRATED` 的机制。
3. **单点 Approval**：`INTEGRATION_READY` = `VERIFIED` ∧ 全部上游 `INTEGRATED`（去掉 Approval 条件）；批次合并树回归通过（`PROMOTABLE`）后按 policy 做风险分级，高风险 → `AWAITING_APPROVAL`；Approval 绑定候选 tree 与风险发现，动作 = "在晋升时的基线上合并、合并树回归通过后晋升候选 X"。
4. **等批准的批次让出队头**：不依赖它的候选照常集成（依赖它的本来就要等它 `INTEGRATED`）；GRANTED 后基线没动 → `PROMOTED`；基线动了 → 在新基线上重新合并并重跑回归，通过即晋升、不再批；冲突或失败 → 按第 1 条回原 Task，新候选需要新的 Approval。
5. **拒绝与过期**：`DENIED` → 批次 `REJECTED`、候选 `SUPERSEDED`、Task `BLOCKED(approval_denied)`，待处理项让人选"带着拒绝理由重做（→ `NEEDS_FIX`）"或"取消 Task"；`EXPIRED` → 重新请求，绝不自动晋升。Mission 级交付 Approval 不变（D70）。
6. **ref 由 Control Plane 独占**：候选 commit 固定到 `refs/axiom/candidates/<id>`；集成基线 `axiom/integration/<missionId>` 的期望 SHA 记库，每个批次开始前核对，不一致即停。
**理由**：单候选批次下 FIX_TASK 那套机制（新 Task 类型、临时集成分支作 launcher 基线、跨 Task `INTEGRATED` 传递、耗尽回退）换不来东西；原 Task 自己修更简单、可追责，并复用已验证的修复循环。单点 Approval 批的是真正要晋升的内容；让出队头避免人不在时整条集成停摆。
**后果**：V1 成功标准第 6 条（ARCHITECTURE §21）与章程 §11 / 成功标准表的括注改为"合并后失败的候选回到原 Task 修复"，M4 出口同改；GLOSSARY §3 / §4.4 / §4.9、ARCHITECTURE §6.3 / §6.7 / §7 / §12 / §13、AGENTS.md Integration 节、章程 §4 / §9 同步。多候选批次的部分失败仍按 D5 的取代规则另开 Decision（DEF-24）。实施：M4。
**取代规则**：以修订行记录；引入多候选批次时另开 Decision。

**修订（2026-10-25，D82）**：单点 Approval 移到交付——集成分支上的合入在集成树回归通过后自动进行；交付（推分支、开 PR）前人批准一次，Approval 绑定交付的 commit；没有漂移候选与重新绑定；CONFLICT / FAILED 回原 Task 的规则不变。

## D80 · M3 出口 10 的延后条目复审（DEF-5 / DEF-9 / DEF-11）与 2026-10-25 文档同步记录 — ACCEPTED（验证者 2026-10-25 按 M3 出口 10 复审，随修复方案提交；Henry 2026-10-25 批准修复方案"按建议"；复审结论只调整触发点、不改 V1 范围，可否决）

**DEF-5（代码知识图 / CodeGraph）**：触发点"M3 验证范围设计时"已过——M3-02 的检查运行器与 M3-03 / M3-03b 的 scope、篡改检查都不需要代码智能，fixture 的测试套件几秒跑完，"受影响测试优先"没有收益；Planner v1 不带仓库分析输入（2026-10-20 复审）。结论：V1 不做；触发点改为 M5 Planner v2（仓库分析输入）或 V2。
**DEF-9（Worker 记分卡）**：触发点"M3 VerificationService brief 定稿前"已过，verdict 结构已定（D65 当前全文）。结论：V1 的只读记分卡并入 M3-09——从 `verification_runs`、`submissions` 与审计派生的投影，指标 = 验证 verdict、通过所需 Attempt 数、篡改 / 越界次数、耗时（成本可得时），样本不足标"数据不足"，不影响路由（D57 第 4 条、D8）；按"skill × 模型 × 角色"的统计随 D77（提议）定。
**DEF-11（agent 退出的立即触发）**：触发点"M3 VerificationService 设计时"已过——验证不经 agent 进程（检查由 VerificationService 直接运行），用不到它；M3-02b 起提交后由 Control Plane 主动释放 Worker 终端（D76），提交路径不依赖退出检测。结论：V1 不做；触发点改为 M3-06 Supervisor 显示 60 秒延迟造成实际等待，或用户提出。
**文档同步（修复方案 ⑥）**：AGENTS.md、GLOSSARY、ARCHITECTURE、章程按 D57 / D60 / D63 / D69 / D70 / D73 / D78 / D79 改写（dispatch capability → 宿主核实身份、Jev 口径、FIX_TASK 与 Approval、Mission 收尾转换、依赖阈值、Gemini → Antigravity、M5 的 DecisionEngine 已在 M2 建成）；AGENTS.md 新增"Authoritative Sources by Topic"；Constitution 只把 D9 / D10 / D13 后面过时的 "proposed" 字样去掉（三者 2026-10-17 已 ACCEPTED，条文不变）。M3-04c 加 `config/scripts/axiom-docs-terminology.test.mjs`，让退役术语（`dcap_`、`--dispatch-capability`、`orchestrationCapability`）不再回到现行文档。
**后果**：DEFERRED 三条的状态栏补本条；M3.md 出口 10 记为完成（DEF-4 / DEF-6 ③ 仍在 M3-05 brief 定稿前复审）。

## D81 · 长期方向与 V1–V3 路线：能力、控制、智能、证据建在 Orca 执行内核之上，团队层视数据而定 — ACCEPTED（方向；Henry 2026-10-25："可以，我同意"；同日 V1 部分由 D82 收窄）

**背景**：三次讨论（Jev × skills × 模型；从 demo 到生产；agent / harness 作为团队成员）需要一个统一方向，全文见项目文档 `claude/integrated-design-v1.md`。
**决定（方向，不是排期；排期见 D82 与 DEF-32–DEF-40）**：
1. **定位**：可信的自主交付——把目标变成经过验证、可解释的改动；护城河是独立验证、证据与治理，加上"执行组合 × 任务 → 结果"的经验数据。
2. **结构**：执行内核（Orca）之上是能力层（harness、skills / 插件 / MCP / 钩子、环境配置、沙盒姿态）、控制层（Control Plane）、智能层（Planner 提议、Jev 类型化判断、统计选择器，都经 `DecisionEngine`、只给建议）、证据与学习层（结果账本、评测、自主度）。团队层（成员档案、负责范围、成员记忆）只在结果数据证明"派谁"影响结果时才建（DEF-32）。
3. **结果账本是唯一的成绩来源**：每次 Attempt 的执行组合与结果，从现有表派生，不新建状态库；LLM 评审意见不当成绩。
4. **Jev** 只做类型化判断，不评价模型、不授予能力或 Approval、不改验证与集成规则，不可用时退回规则；进产品前先在开发流程里校准。
5. **自主度**按仓库 × 范围 × 任务类型 × 风险、凭指标逐级授予，永不全局放开（DEF-35）。
6. **路线**：V1 可信闭环（D82）→ V1.5 Axiom 开发 Axiom（评测集与误放行率、仓库环境配置、第三种 provider、Jev 失败归因）→ V2 真实项目试用（按数据选 agent、skill 建议、自主度阶梯、replan 自动分级；团队与记忆视数据而定）→ V3 自主维护（事件触发、无界面常驻、多人、手机端）。
**理由**：三件事是同一闭环的三个面（谁来做、用什么做、凭什么信它）；分开设计会各自长出状态与评分体系。
**后果**：DEF-15 以本条关闭；ARCHITECTURE §23。
**取代规则**：每个阶段开始前出里程碑计划并复审本条。

**修订（2026-10-25，记忆与 skills 分期；Henry 2026-10-25："可以，补进计划文档"）**：第 6 条的 V1.5 加 Lesson 与整合运行（DEF-17，含 Mission 记忆图 DEF-10 ②）、记分卡成本轴（DEF-18）、计划推演（DEF-10 ①，随 DEF-41 试点）与模拟 Worker 压测（DEF-10 ⑤，随 DEF-33 评测）；V2 加 Skill Registry 与 skill 补丁（DEF-4）、harness 选档与定时整合（DEF-18 / DEF-17）；参数化内化视 V2 数据；V1 只有 M3-08 的两个钩子（token 用量、压缩后重读任务说明）和 M4 证据驱动的完成报告（DEF-10 ④）。系统可以改进自己的记忆、skills 与 harness，永不改自己的规则（权限、必需检查、审批、合入顺序不在进化范围内）。

## D82 · V1 精简：Worker 当黑盒、验证当白盒，交付即 PR，两种 provider；实时消息、审批桥、LLM 审查与监工、Jev、第三种 provider 移出 V1 — ACCEPTED（Henry 2026-10-25："可以，我同意你对V1精简的建议"；验证者 2026-10-25 提议，独立复审代理结论一致）

**背景**：Henry 问 Axiom 是否设计得过于繁琐。复审：41 个 `axiom.*` 方法、12 组状态定义、12 条不变量；80 条决定、30 条延后项；A-lite 116 次 attempt（每个任务平均 2 次）、sidecar 平均 15 条断言；M3 从 11 个任务涨到 16 个。主干（计划、Task 图、Attempt、独立验证、修复循环、串行合入、证据）在 M1–M3 已基本建成；剩余计划大多在加管理 agent 的复杂度，不是加可信度。
**决定**：
1. **保留不动**：目标与计划（人批准、有版本）、Task 依赖图、隔离 worktree、独立验证（测试、改动范围、篡改、密钥；确定性 FAIL 不可推翻）、修复循环、重启恢复、预算、人的决定只在桌面端（D78）。
2. **Planner 是对话**：Planner 在 Mission 对话里与人商量（结构化对话通道、只读），只能提议；提案经确定性校验（格式、依赖环、并行就绪 Task 的 `allowedPaths` 不重叠、每条 Goal 验收有 Task 覆盖）后以计划卡呈现，改版显示差异，人在桌面端批准。长 Mission 每次重新规划开新会话，只带目标、当前计划与证据摘要。
3. **Worker 是黑盒**：每个 Attempt 一个无界面进程（`codex exec` / `claude -p`），沙盒 `workspace-write`、不弹审批、网络关闭；产出 = 提交 + 报告文件，进程退出时由宿主快照候选并代为提交（报告与 Artifact 记 `attempt:<id>`）。疑问、阻塞与建议的后续工作写进报告，由 Control Plane 转成对象，答案进下一次 Attempt 的强制上下文。V1 没有干活中途的实时消息、Worker 之间的交接与审批桥（DEF-39）；TUI 通道与现有 `axiom attempt` 提交路径保留为后备。过程记录在 Task 页实时只读可见。
4. **两种 provider，都能当 Planner 与 Worker**：Codex 与 Claude Code 从一开始都支持，两者都能担任 Planner（结构化对话通道、只读）和 Worker（无界面运行器、各一个适配器）；每个 Mission 由人选（或按 policy 默认）谁规划、谁干活，可以交叉搭配（如 Codex 规划、Claude Code 干活）。Antigravity 在 V1 之后第一个接入（DEF-37）。
5. **验证**：每条验收标准要么有命令能检查，要么标"人工确认"；`INCONCLUSIVE` 交人处置；V1 不做 LLM Reviewer（DEF-40）。Supervisor 只用规则（超时、超预算、无输出、进程退出 → D68 `interrupted` 或重试）。V1 不接 Jev（DEF-38）。
6. **集成与交付**：串行队列，每次一个已验证候选合到最新集成头、跑全量回归，失败回原 Task（D79）；没有漂移候选与重新绑定。一次交付批准（绑定 commit）→ 推分支、开 PR，PR 描述附证据；仓库自己的 CI 与审查是最后一道关；没有远程仓库时退回本地合入。
7. **重规划**只由人发起（D8 修订）。
8. **治理与文档**：Constitution 收为承重的 7 条不变量（1–4、8、11、12），其余并入实现规则；一个主题一个权威文档；决定写短；DEFERRED 只登记排进计划的事；上游 Orca 只在需要某个修复时同步。ARCHITECTURE §10、GLOSSARY 的消息章节与 Constitution 在 M3-10 按本条改写。
9. **开发流程（A-lite）**：范围按目录 + 改动预算，受保护路径硬拦；sidecar 只放本任务的检查，长期守卫合入后转成正式测试；每次 attempt 只跑受影响的 e2e，全量放在合入与里程碑；验证记录从日志生成。
**修订**：D8（重申）、D57、D58、D60、D63、D77、D79；章程 §8 / §9 / §10 / §11 / §12；ARCHITECTURE §13 / §19 / §20 / §21 / §23；M3.md。
**后果**：V1 成功标准"至少三种 provider"改为两种（Codex、Claude Code，都能担任 Planner 与 Worker），"八种 typed messages"改为经提交报告交付；M3 剩余任务按 M3.md "V1 精简后的 M3" 重排，M3-07 移出 V1；M4 按第 6 条写计划；DEF-32–DEF-40 登记。粗估 V1 剩余约 15 个任务、2–2.5 周。
**取代规则**：以修订行记录；V1 验收前复审被移出的各项。

**修订（2026-10-26，按角色选模型与默认交叉；Henry 2026-10-26："加入M3-08b范围"）**：M3-08b 加两项——① 按角色选模型：policy 从按 provider 选模型改为按角色（Planner 默认用最强一档、推理强度高；Worker 用编码模型，推理强度按 Task 风险，已有）；② 默认交叉：Planner 与 Worker 默认用不同 provider，只装了一家时退回同一家，并在执行组合里记下。快速模型的并行扫描不在 Axiom 层单独编排（Claude Code、Codex 内部已经用小模型并行探索代码）；LLM 交叉审查仍按第 5 条留在 V1 之外（DEF-40）。每个 Attempt 已记录模型、推理强度、结果与 token 用量，V1.5 / V2 按这些数据给各角色定档（DEF-18、DEF-38）。依据：Anthropic 实测多 agent 系统的 token 用量约为普通对话的 15 倍，且大多数编程任务能真正并行的部分比调研少（Anthropic Engineering，2025）。

**修订（2026-10-27，M3-08b brief 定稿时，验证者）**：按角色选模型的落地形态——`routing.roles.{planner,worker} = { provider?, model?, effort? }`，`routing.crossProvider`（默认开），`routing.requireCertified`（默认关）；`routing.models`（按 provider）保留为 `model` 的回退。默认值**不写死模型 id**：Planner `policy-default` + 推理强度 `high`，Worker `policy-default` + 按风险（现状）——harness 的默认模型是订阅一定有的，更强一档由 policy 指定，分档等 DEF-18 的证据；交叉的依据是已批准 PlanRevision 的 `provenance.actor`，只装一家时退回同一家并记进 `agent_spec.created` 与执行组合。

**修订（2026-10-26，路线复审 B：交付怎么开 PR；Henry 2026-10-26："同意你的建议，ABC可以按照你的建议修正"）**：第 6 条的"推分支、开 PR"复用 Orca 的 hosted-review 子系统（`hostedReview.create`：GitHub 走用户自己的 `gh pr create`，GitLab 走 `glab`，Bitbucket / Azure DevOps / Gitea 走各自 REST，凭据都是用户自己的；之后用 `github.prChecks` 等读仓库 CI 与评论作为"最后一道关"的证据）。与 M0 / D37 不冲突：M0 的"`api.github.com` 请求数为 0"是产品自己的冷启动 / 空闲出站，D37 本来就允许用户主动触发的请求；人批准交付后用用户自己的工具与凭据推送和开 PR，每次记审计。`gh` 没装或没登录（`auth_required`）→ 推分支后在用户浏览器打开 compare 页并预填标题与说明，由人创建；没有远程仓库 → 本地合入。PR 描述放摘要与证据引用，证据全文在本地 Artifact。`axiom doctor`（M3-10）预检 `gh`。不用 MCP 开 PR：这是人批准后 Control Plane 的动作，不交给模型的工具。写进 M4-2；DEF-20 ⑨、DEF-34 同步改。

**修订（2026-10-26，路线复审 §2 / §5；Henry 2026-10-26："同意你的建议，ABC可以按照你的建议修正"）**：① M3 出口 3 改为"确定性 FAIL 不能被任何提议或人的 `axiom.verification.resolve` 推翻"（V1 没有 Reviewer，resolve 只能收敛 `INCONCLUSIVE`），单测 + e2e 归 M3-05；② 第 3 条的"阻塞与建议的后续工作写进报告、由 Control Plane 转成对象"归 M3-04b：报告里的 BLOCKED 原因 → Task `BLOCKED` 待处理项（D70 按原因解除），"建议的后续工作" → 待处理项卡片（DEF-22 ⑮ (10)），人决定是否建 Task；③ 第 2 条的"每次重新规划开新会话"写进 ARCHITECTURE §20 的 M5 行；④ M3-04b 的旧任务行按本条改写（无 Reviewer、无 `axiom attempt recap`、无中途 INFORM）。

**修订（2026-10-26，借鉴 Claude Code 团队的审查流程；Henry 2026-10-26："我同意，我觉得取长补短才可以让项目和产品越做越好"）**：对照 "How the Claude Code team does code review"（Addy Osmani 2026-10-26 转载）：V1 的层次已对应——他们的开 PR 前自检 = Worker 提交契约 + 白盒验证不采信 `checksRun`；可阻断的安全审查与自动检查 = D65 `repositoryGates` / `dangerousPathPatterns` + VerificationRun；按风险分级的人工批准、bot 批准不算、批准只对一个 commit 有效 = Task `risk` + 一次性绑定候选的 Approval + 不变量 4 / 12；合并队列 = 串行 Integration Queue + 集成树回归；交付即 PR（第 6 条）。吸收五条不需新子系统的做法进已排任务：① M3-04b——Worker preamble 加提交前自查（跑列出的验证命令、按验收标准与仓库规则重读 diff、没跑的要说明；仍是陈述）与修复循环收敛细则（按错误类别报告、不重复已关闭的发现、超过 `maxAttempts` 升级重估方案；"后几轮只看新 diff"只适用于 V1.5 Reviewer）；② M3-09——人工处置改为类型化处置 + 理由（`fixed | rejected | intentional | not_worth`），作为 DEF-33 / DEF-40 的噪音样本；③ M4 交付——PR 正文与提交契约带 Testing / Risk / How to revert；④ DEF-32——REVIEW.md 就是"仓库经验文件"的形态，Axiom 自身的 `REVIEW.md`（根目录）从验证记录起手写，DEF-40 落地时作为 Reviewer 指引；⑤ DEF-33——"事故集即评测集"：误放行与回滚逐条进评测集，审查器的提示词 / 工具 / 模型变更后重新评分。**不进 V1**：每个候选都过 LLM 审查与多 agent 投票（DEF-40 / DEF-41 仍 V1.5；他们记录过 agent 作者与 agent 审查员互转 50 多轮，正是 Reviewer 必须在确定性检查之后、不能推翻 FAIL 的理由）、低风险自动合并（DEF-35）、按变更的风险分类器（DEF-38）。"验证是白盒"不变。

**修订（2026-11-11，V1 的复用原则；讨论稿 `claude/interrupted-continuation-discussion-v1.md` §9.3 之后的"已定"段；Henry："同意你的观点护城河要认真自己做，新建的东西先找现成的；已经跑通的，不为换成更好的而重做"）**：V1 里 ① 护城河——独立验证、证据、治理、恢复与续作的规则——自己做；② 新建的东西先找现成的：Orca 有的复用它的机制与证据，分析过的项目借规则与思路；借来的先核实，别家规则成立的前提要先对上，不照搬策略；③ 已经跑通的，不为换成更好的而在 V1 里重做（例如 Worker 通道按本条不换）。V1.5 起按 D55 逐子系统替换。

**修订（2026-11-13，验证者的细则，M3-09-2b-1 brief `.axiom-work/briefs/M3-09-2b-1.md`；已向 Henry 报告，Henry 可推翻）**：2026-10-26 修订行 ② 的类型化处置落成一条由 Control Plane 执行的规则，四个值不增不减：判 `FAIL` 一律记 `fixed`（退回去修）；机器标出问题而人判 `PASS` 时必须在 `rejected`（标错了）、`intentional`（标出的改动是有意的）、`not_worth`（确有其事但不值得修）里选一个；计划本来就要人确认的审查（`acceptance_human`、`non_code`）判 `PASS` 时不记类型——没有被驳回的"发现"。"计划要求的人工确认"按验证记录自己的原因码判定（`acceptance_human`、`non_code`），其余原因（`test_tampering`、`dangerous_change`、`diff_too_large`、`environment`、`plan_invalid`、`policy_invalid`、`flaky`、`known_flaky`，以及缺失或不认识的原因）都算机器标出的问题。类型描述整条 run，不是每条发现；不满足规则的调用整体拒绝、不写任何东西。规则放在一个共享函数里，界面读同一个函数来决定要不要让人选、能选哪几个，不另写一份。这些类型是 DEF-33 噪音度量的样本，V1 只存不算。

**修订（2026-11-28，角色的模型只跟着角色自己的 provider；Henry 在待定事项 `claude/decisions-pending-2026-11-19-v1.md` 第 26 件选了"A：用换上来那家自己的模型"）**：2026-10-27 修订行的解析顺序补一条——角色既指定了 provider 又指定了模型、而实际选中的不是这一家时（回退），不用角色的模型，改用选中那一家自己的（`routing.models` 里那一家的，没有就是 harness 默认）；力度仍按角色取。角色只指定了模型、没有指定 provider 时照旧用于选中的那一家。Planner 与 Worker 是同一条规则。随 M3-09-4c-2d 实现。

**修订（2026-11-30，Henry："可以，第 45 件按改简单后的 B、第 46 件按 A"；待定事项 `claude/decisions-pending-2026-11-30-v1.md` 第 45 件）**：2026-10-26 路线复审 B 那一行里“`gh` 没装或没登录 → 推分支后在用户浏览器打开 compare 页并预填标题与说明”改为：交付本身不打开浏览器、不拼链接。PR 开不成时分支照样在远端，待处理项用文字写明原因（缺登录时带上内核那一行登录提示），再交付一次即重试；“在浏览器里打开评审页”的按钮（用内核渲染进程里现成的链接函数）与“复制标题、说明”的按钮随 M4-11b 做在页面上。随 REMOTE-2b 实现。验证者的细则（Henry 可推翻）：同一行里“复用 Orca 的 hosted-review 子系统（`hostedReview.create`）”落为直接调用各平台适配的 `createReview`——`hostedReview.create` 要求头分支是当前检出的分支，而集成分支从不检出。

## D83 · Agent 账号目录改用 Axiom 的做法（方法 A）：登录沿用 Orca 的账号系统，账号目录由 Axiom 单向配置、按允许名单启用，按 harness 适配器逐个迁移 — ACCEPTED（Henry 2026-10-25："同意你的意见"；验证者 2026-10-25 提议）

**背景**：M3-08 合入后查实（只读代码梳理）：无界面 Worker 用的是用户当前选中的 Codex 账号目录（系统默认时就是 `~/.codex`），连同其中全部 skills / 插件 / MCP / 钩子；Orca 的账号目录做法是"同一套配置换个账号用"——软链 `~/.codex` 的资源目录、`config.toml` 双向同步并写回 `~/.codex`，做不到逐项过滤；复制 `auth.json` 会因刷新令牌轮换让原登录失效（Codex 官方：同一份 `auth.json` 不能被并发任务刷新）。Henry 不要两套登录，也担心账号信息外传——核实：登录是本机运行的官方 CLI，凭据存在本机；通往 Orca 团队的通道在 M0 已全部关闭并有测试（D25、D37 / D38、D40，`src/shared/product-egress-policy.ts`）。
**决定**：
1. **一套登录**：继续用 Orca 的账号系统登录与管理令牌（官方 `codex login`、刷新、额度）；去掉"系统默认（直接用 `~/.codex`）"选项，第一次在 Axiom 设置里登录一次。
2. **账号目录由 Axiom 布置（方法 A）**：配置由 Axiom 单向写入；skills / 插件 / MCP / 用户钩子按允许名单启用，默认空；不软链 `~/.codex` 的资源，不写回 `~/.codex`。用户自己在 Workbench 开的会话也按这份名单；Mission 的 agent 再按 policy 收窄（有外部副作用的默认拒绝，钩子单独审过才可启用）。Axiom 自己的状态钩子是产品代码，交互会话保留，无界面 agent 不装。
3. **令牌**：同一账号目录被多个进程共用；启动 agent 前若令牌临近刷新，先在 Orca 已有的目录锁下刷新一次。
4. **记录**：每个 Attempt 在 `attempt.started` 审计里记录 requested 与 effective 的执行组合（harness 版本、配置 hash，skills / MCP / 插件 / 钩子各带内容 hash），不一致记 `launch_mismatch`。
5. **按 harness 适配器迁移**：每个 harness 一个适配器——指向 Axiom 管理的目录、凭据位置、最小配置与允许名单、列出实际启用项并算 hash。V1 做 Codex（M3-08c）与 Claude Code（M3-08b）；没迁移的 harness 在用户终端里保持 Orca 现有做法，不能承担 Attempt（D57）；Antigravity 随 DEF-37 迁移，其余见 DEF-42。
6. **外联验证**：M3-08c 之后的真实 Codex 冒烟同时录制运行期间全部出站连接，只允许 OpenAI 的域名（V1 成功标准"不向原厂端点发请求"提前验证）。
**理由**：一套登录、一份凭据；配置显式、可审计；不再改用户的 `~/.codex`；适配器隔离各 harness 的差异。
**后果**：Orca 的 Codex 账号代码与上游分叉（D56：只摘安全与 provider 修复）；WSL 账号随 Windows（V1.x，D67）再迁移；D77 加修订行；M3-08c 按本条重写；DEF-42 登记。
**取代规则**：以修订行记录。

**修订（2026-10-25，拆分与处理细则；Henry 2026-10-25："可以的"）**：落地拆成三个任务——**M3-08c** 账号目录由 Axiom 布置（布局模块单向生成配置、去掉指向 `~/.codex` 的软链、钩子只留 Axiom 自己的状态钩子、项目信任写到账号目录；添加 / 重新登录 / 切换 / 启动都走它；允许名单 V1 只有 skills 与 MCP）；**M3-08d** 去掉系统默认、Axiom 不再碰 `~/.codex`（没有账号时 Codex 拒绝启动、普通终端不受影响；镜像目录、令牌回拷、会话历史回填与链接停用；设置页去掉系统默认；e2e 预置测试账号）；**M3-08e** Worker 一侧（显式账号目录、无界面运行关掉钩子、启动前按需在锁下刷新令牌、记录执行组合与 hash、M3-08 的两项后续）。顺序 08c → 08e → 真实冒烟与外联录制 → 08d → 08b。处理细则：`~/.codex` 里的模型设置、profile、全局 `AGENTS.md`、prompts 不再带进 Axiom 的会话，会话里临时改的设置下次启动不保留；`~/.codex` 的会话历史在 Axiom 里只能看、不能接着跑；以前装进 `~/.codex/hooks.json` 的 Axiom 状态钩子做一次清理（先备份，只删我们自己那条与它的审批），之后不再碰 `~/.codex`；V1 允许名单只支持 skills 与 MCP，插件与用户钩子以后再加；orcad（远程 / WSL）V1 不动。

**修订（2026-10-25，远程主机与跨机器的 skills / MCP；Henry 2026-10-25："同意，先这么定，之后如果还需要修改再修改"）**：① 处理细则里的"orcad（远程 / WSL）V1 不动"改为：远程（非 WSL）主机上的 orcad 与桌面共用同一套账号服务，它自己的账号目录同样按本条布置（M3-08c 起已是如此，不需要 orcad 专用代码）；远程主机的账号在 Axiom 设置页按机器管理，登录沿用 Orca 的主机登录流程（`accounts.hostSignIn*`：登录在那台主机上运行，Codex 用设备码，桌面只显示要打开的网页并转交验证码，凭据不离开那台主机），随远程执行一起做（DEF-43）；WSL 账号随 Windows（V1.x，D67）。② 允许名单只有一份，放在 Axiom 设置里，不按机器分；skills 由 Axiom 从本地 Skill Registry 装到要运行的机器上（DEF-4，V2），复用 Orca 的 skill 打包、内容 hash、按机器安装与版本跟踪部件，来源从 Orca 的云换成本地 Registry；网址型 MCP 随名单走，本地程序型 MCP 由每台机器各自安装，Axiom 只检查，缺了记 `attempt.launch_mismatch`；凭据始终留在运行 agent 的那台机器上。③ M3-08b 查清 Claude Code 从 Claude 账号读取 skills 的行为（Anthropic 支持文档：从账号单向同步），能关则关，关不了就记进执行组合。

**修订（2026-10-26，路线复审 C；Henry 2026-10-26："同意你的建议，ABC可以按照你的建议修正"）**：第 2 条的"Mission 的 agent 再按 policy 收窄"不在 V1：V1 只有全局允许名单（默认空，已是最严），按 Mission 收窄随 Skill Registry 进 V2（DEF-4）；每个 Attempt 实际启用项已记在执行组合里（M3-08e）。

**修订（2026-10-26，验证者，⑥ 的证据）**：真实 Codex 冒烟（`.axiom-work/verifications/M3-08-smoke-real-codex.md`）：布置后的账号目录里，Codex 的出站只有 OpenAI 域（`chatgpt.com`、`ab.chatgpt.com`，按进程归属到 `codex`）；名单之外的唯一尝试是 Codex 自己在 app-server 通道上的 Homebrew 更新检查（`formulae.brew.sh`、`raw.githubusercontent.com`），被代理拒绝后 Planner 照常完成，无界面 Worker 没有做更新检查；两次运行 `auth.json` 都没有刷新，所以没有回拷；没有观察到 Statsig 流量。M3-08d 在布局与无界面 `-c` 参数两处钉死 `check_for_update_on_startup = false`、`[analytics] enabled = false`、`[feedback] enabled = false`、`features.remote_plugin = false`。验证阶段的 `pnpm install` 走 `registry.npmjs.org`，归属到 pnpm，不是 agent 出站。

**修订（2026-10-26，M3-08d 的三个口径；Henry 2026-10-26："我同意你提出的三个建议"）**：① **平台范围**：M3-08d 的"去掉系统默认、不再碰 `~/.codex`"只在 macOS / Linux 主机生效（D67：V1 = macOS + Linux；本条"按适配器逐个迁移"）；Windows 与 WSL 的账号目录保持 Orca 现状（镜像与会话桥接照旧），文档写明，随 V1.x 的 Windows 清单迁移。② **没有账号时的拒绝**：选中账号为空时，Codex 的 Planner / Worker 启动明确拒绝、不退回 `~/.codex`——AgentFactory 的过滤原因新增 `no_account`（排在 `not_installed` 之后：`not_installed → no_account → not_certified → disallowed → tier_too_low`，D57 第 2 条的顺序随之更新，术语表 §4.13 同步），UI 提示"去设置页添加 Codex 账号"；旧客户端 / 手机端仍可能发 `accountId: null`，按拒绝码处理、不改参数 schema。③ **普通终端**：Workbench 普通终端里手敲的 `codex` 用用户自己的 `~/.codex`，Axiom 不再往里装状态钩子，这类会话的状态不进 Axiom；选中账号的会话（`CODEX_HOME` = 账号目录，带 Axiom 的钩子）不受影响。`~/.codex` 的读取（会话发现、AI vault、用量、MCP 表的只读复制、D56 守卫）按本条"只读查看"继续允许。

**修订（2026-10-27，验证者，⑥ 复录）**：M3-08d 钉死后在 main `9f4f56063a` 复录（证据 `.axiom-work/smoke/real-codex-worker-20261027-025709/`，记录 `M3-08-smoke-real-codex.md` 的 "Re-recording" 节；两测 `2 passed (3.9m)`）：无界面 Worker 的 argv 带四个钉死项，账号目录两次快照 `check_for_update_on_startup = false` / `[analytics] enabled = false` 都成立；Worker 出站只有 `chatgpt.com`（5 次）加验证阶段 pnpm 的 `registry.npmjs.org`；Planner（app-server 通道）出站 `chatgpt.com` 12 次，`formulae.brew.sh` 不再出现——钉死在 app-server 通道上生效。**剩余一条**：app-server 进程启动时取一次 `https://raw.githubusercontent.com/openai/codex/main/announcement_tip.toml`（Codex 的公告 / 提示源，`codex-rs/tui/src/tooltips.rs`；对二进制做只读 `strings` 探测，这是其中唯一的 `raw.githubusercontent.com` 地址；0.163.0 没有任何配置项、feature 开关或环境变量能关掉它；更新检查是另一个模块，钉死关掉的正是它）。性质：匿名 GET 一个公开 TOML，不带账号信息，到 GitHub 的只有 Codex 的 User-Agent 与客户端 IP；2 秒超时，失败无副作用；`codex exec`（Worker）不取。V1 口径：记为 ⑥ 的已知残余，证据写明；要彻底堵住只能由 Axiom 自己给 harness 进程加出站策略（本机代理 / 域名放行名单），作为 V2 候选提给 Henry。另：`configSha256` 在启动与结束之间移动的原因已归属——三个状态都是 Axiom / Orca 写的（布局输出 → Orca 的工作区信任把 `[projects."<Mission 工作区>"]` 追加到文件末尾 → 下一次布局把这个运行时保留表挪到 `check_for_update_on_startup` 之后，内容不变），Codex 没有改过 config.toml；审计里的 `configSha256` 早于信任追加，所以它标识的是 Axiom 写的布局而不是 Codex 实际读到的文件，M3-09 / M3-10 收紧启动证据时处理。

**修订（2026-10-27，M3-08b brief 定稿时，验证者；拆分待 Henry 确认）**：⑤ 的 Claude 适配器分两步——**M3-08b**（Attempt 一侧）：Attempt 只用选中的受管 Claude 账号目录（`CLAUDE_CONFIG_DIR`，凭据位置按平台记为 `keychain` / `file`，Axiom 从不读、复制或搬动凭据），无账号时 `no_account` 拒绝（与 codex 同一过滤原因、同一审计），"不默认继承"靠每次启动的隔离实现：`--setting-sources=` 空、Axiom 写的 `--settings`、`--strict-mcp-config` 允许名单、`syncClaudeAiSkills: false`、`syncClaudeAiPlugins: false`、`enabledPlugins: {}`、`CLAUDE_CODE_DISABLE_BUNDLED_SKILLS=1`，启动后按 `system/init` 事件记录实际启用项（`attempt.launch_observed`），名单之外的记 `launch_mismatch`；**M3-08f**（账号目录由 Axiom 布置，M3-08c 的 Claude 版，提议）：`skills/` 只放允许名单、不再把用户 Claude 目录的 skills / commands / agents 链接进账号目录、Axiom 写最小 `settings.json`（交互会话保留 Orca 的状态钩子）、`.claude.json` 的 MCP 按名单——在它合入前，Orca 的账号刷新链进来的 skills 会以 mismatch 的形式出现在证据里，这是有意的分期状态。③ 的答案：Claude Code 从 claude.ai 账号同步 skills 的行为可以按调用关掉（设置键 `syncClaudeAiSkills`，`--settings` 里为 false 时该次调用不下载、已同步的被屏蔽并隐藏；项目设置里不生效），M3-08b 在两种角色都这么钉。Claude 的出站钉死（D83 ⑥ 的对应项）：环境变量 `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1`、`DISABLE_AUTOUPDATER=1`、`DISABLE_TELEMETRY=1`、`DISABLE_ERROR_REPORTING=1`、`DISABLE_BUG_COMMAND=1`，真实冒烟时录出站核对。

**修订（2026-10-28，M3-08f brief 定稿时，验证者；Henry 2026-10-28："同意"）**：⑤ 的第二步从"Claude 账号目录由 Axiom 布置"改为 **Mission 启动时的隔离**（M3-08f），依据是探测证据（`.axiom-work/verifications/M3-08f-isolation-probe.md`，宿主 CLI 2.1.309 与验证者容器 2.1.312 结果一致）与 Orca 的实现：(a) Claude 的登录在 macOS 钥匙串里按 `CLAUDE_CONFIG_DIR` 路径取键，Mission 只能用与交互会话同一个受管账号目录，没有"Axiom 自己的 Claude 目录"；(b) Orca 的 `prepareLaunch()` 每次交互启动都把用户 `~/.claude` 的 skills / commands / agents / plugins 链进账号目录、复制 `settings.json` 并合并 `.claude.json`，Axiom 改布局会和它打架；(c) 无界面 `claude -p` 在 `--setting-sources=` 为空时已经不读用户层与仓库层的任何定制（skills、agents、commands、hooks、`.claude.json` / `.mcp.json` 的 MCP 全部不出现在 `system/init`，钩子不跑）——M3-08b 的钉死就是承重隔离；(d) `--managed-settings '<内联 JSON>'`（`--help` 不列，两版都认；文件路径形式被静默忽略）提供 Worker 改不动的策略层：`strictPluginOnlyCustomization`、`disableAllHooks`、`disableSkillShellExecution`、`disableClaudeAiConnectors`、`disableRemoteControl`、`isolatePeerMachines`、`permissions.disableBypassPermissionsMode`、`sandbox.enabled`；SDK 0.3.284 的 `Options.managedSettings` 对象会被序列化成同一个 argv；(e) 干净启动仍会报告 harness 自带项（`path: "builtin"` 的插件；`CLAUDE_CODE_DISABLE_BUNDLED_SKILLS=1` 之后剩 `doctor`、`plugin-authoring`），M3-08b 的 mismatch 把它们全算成意外，所以 `claude` 认证过不了。M3-08f 交付：两种角色的策略层（Worker argv 与 Planner pins）、Planner 启动不触发账号刷新（`prepareLaunch({ refresh: false })`；Worker 路径本来只读路由）、`certified-providers.ts` 记 `launchBaseline`（harness 版本 + 自带 skills + 证据），mismatch 规则改为"名单 ∪ 基线之外的 skill、非 builtin 插件，版本与基线不同记 `harness_baseline_stale`"，账号目录的表面快照只记名字与类型。排除项：`--bare` 只认 API key、不读 OAuth / 钥匙串，与 BYO 订阅冲突；`--safe-mode` 不比空设置源更强；`--restricted` 留给 M3-10。Axiom 自己给 Claude 配 skills 的渠道是 `--plugin-dir`（策略层唯一放行的来源），另开任务。**⑥ 的后续（同日，Henry "同意"）**：**M3-08g** 现在做——每个 harness 一张出站环境变量表（`HTTPS_PROXY` / `HTTP_PROXY` / `ALL_PROXY` 指向本机死端口，`NO_PROXY` 只放 harness 自己的域；Codex 已探测遵守，Claude 的名单由验证者录制得出），接进无界面 Worker 的环境与结构化 Planner 的 pins，名单之外的请求得到 connection refused 并留在证据里；Worker 跑的命令另有 Claude `sandbox.network` / Codex `network_access=false`，两层都留；合入后验证者用录制代理替掉死端口把两个 harness 复录一次。**DEF-46** 登记为 V2：Axiom 本机出站代理（逐 Attempt 证据与策略），条件触发，见 DEFERRED.md。

## D84 · Claude Mission Planner 通过 Axiom 的 MCP 工具提案，agent → Axiom 的通信统一走 MCP；结构化通道的回合结束无提案即结算 — ACCEPTED（Henry 2026-10-28："没问题，可以按照这个方式来走"；验证者同日提议，架构图经 Henry 看过）

**背景**：2026-10-28 的真实 Claude 冒烟（`.axiom-work/verifications/M3-08-smoke-real-claude.md`）里 Worker 两遍全过，Planner 两遍都卡在 `ANALYZING` 直到 35 分钟预算：审计只有三条 `attempt.permission_denied{Bash}`。宿主探测（Claude Code 2.1.312，smoke 账号，Planner 的精确规则与策略层；`.axiom-work/logs/claude-planner-permission-probe-20261028-210127.txt`、`…probe2-20261028-210541.txt`）查实：(a) 提示词印的配方 `axiom plan propose … --file /dev/stdin --json <<'AXIOM_PLAN_JSON' {JSON} AXIOM_PLAN_JSON` 在到达任何 allow 规则之前就被 Claude Code 的 Bash 安全分析拒绝（"brace with quote character (expansion obfuscation)"：heredoc 正文里未加引号的 JSON 花括号），`Bash(axiom plan propose …:*)` 永远匹配不上，Mission 会话的 `denyPermission` 直接拒绝——Planner 没有任何输出通道；e2e 的 stub 自己用 `/bin/sh -c` 执行配方，绕过了 Claude 的权限系统，所以从没暴露。(b) "写一个文件 + 单行命令"的路线今天能通（`Edit(//<attemptDir>/proposal.json)` 规则放行 Write、单行命令被前缀规则放行、工具级 `deny: ["Write"]` 会整个关掉 Write、`Write(//…)` 规则无效），但它仍押在 Claude Code 的两条私有规则上——Bash 安全分析的启发式与路径规则的语义——下次升级任一条再变，Planner 又会哑掉。Henry 的问题正是"之后 claude 或 codex 升级会不会再出类似的事"。(c) 结构化通道上回合结束却没提案没有任何结算：恢复规则 c′（D59）只管终端通道的"shell 回到前台"，`policy.budget.maxRuntimeMinutes` 默认没有，会话一直 `ready`，Mission 永远 `ANALYZING`；内核本来就知道回合何时结束（`session_state_changed: idle` 与 `result` 帧）。(d) 讨论过"Axiom 直接驱动 TUI 当隧道"：凭据在任何通道里都只由 CLI 自己读，TUI 不多得什么；TUI 的屏幕不是接口，每次改版都变，而且无人值守时审批弹窗只能 bypass 或由 Axiom 替人点"同意"——后者是章程禁止的模型自批权限；两家的机器接口（Claude stream-json / Agent SDK、Codex app-server）才是被版本化、被 IDE 产品压着的那层。

**决定**：
1. **agent → Axiom 只走 MCP 工具。** Axiom 自己的 stdio MCP 服务器 `axiom attempt mcp --mission M --attempt A`（CLI 子命令，复用 CLI 已有的 RPC 客户端与注入的会话身份），V1 暴露 `plan_propose(proposal)`：经既有的 `axiom.plan.propose` 变更进 Control Plane 校验、policy 检查、归属后持久化；校验结果作为工具结果原路回到模型，同一回合修正。提示词里不再有任何 shell 配方或文件约定；权限只放行工具名 `mcp__axiom__plan_propose`。MCP 是两家共同承诺并带版本协商的标准协议，工具名级权限不经过 Bash 启发式、不经过路径规则、不碰文件；同一个服务器给 Claude、Codex（M3-10 随 app-server 通道接入 `mcp_servers.axiom`）与将来的第三家复用，也是 Worker 类型化消息（`question` / `blocked` / `request_subtask` / `submission`）的通道（M3-10）。
2. **Claude Planner 的 pins** 加 `mcpServers`（只含 axiom，命令是内核解析出的 CLI 启动器绝对路径，解析不到就 `planner.launch_failed`）与 `strictMcpConfig`；规则集 allow `Read / Grep / Glob / LS / Bash(git log:*) / Bash(git diff:*) / Bash(git show:*) / mcp__axiom__plan_propose`，deny 维持 `Edit / Write / MultiEdit / NotebookEdit / WebFetch / WebSearch`——Planner 重新是只读的。Codex 配方不变（本来就是文件）。
3. **结构化通道的回合结算（c″）**：内核 Mission pins 加可选钩子 `onTurnSettled`（每个回合结束恰好一次），Axiom 在没有 `planner.proposed` 时记 `planner.attempt_failed{reason: no_proposal, evidence: turn_settled, outcome}` 并 `stopPlanner(…, 'no_proposal')`；Mission 状态不变（同 c′），`mission.plan` 可再次发起；与 60 秒对账幂等。协议无关的兜底：Planner 的运行预算默认 `PLANNER_RUNTIME_BUDGET_MINUTES = 30`（policy 可覆盖），到期按 D60 / D68 结算 `runtime_budget_exceeded`。
4. `attempt.permission_denied` 记被拒工具的输入摘要（Bash 记命令、文件工具记路径，脱敏、≤ 200 字），`denyPermission(toolName, input?)` 作为可选第二参数。
5. e2e 的 Claude Planner stub 改成真的经 stdio 调这个服务器（`initialize` / `tools/list` / `tools/call`），并加 `AXIOM_E2E_PLANNER_NO_PROPOSAL=1` 模式证明 c″。stub 证明的是服务器与 pins，证明不了 Claude 的权限匹配器——那是真实冒烟的事。
6. **升级的制度**（M3-10 落地）：与 harness 的接触面压到三处——启动参数与环境、MCP、事件流（Orca 翻译，随上游同步）；版本漂移从"记录"改成"阻断"（`harness_baseline_stale` 时该 provider 的 Mission 不启动），复验由 `axiom doctor harness` 一致性探测完成（init 形状、策略层生效、MCP 往返、`NO_PROXY`、规则外拒绝；结果就是认证证据，DEF-8 落地）；SDK 钉版本；用户的 CLI 自动升级不禁止，但 Mission 只在探测过的版本上跑。TUI 只留给 Workbench 里的人，以及结构化通道真坏时的降级后备——降级后审批由人答，Axiom 永远不替人点"同意"。
7. 依赖：`@modelcontextprotocol/sdk` 以 Agent SDK 已解析的同一版本（1.32.1）加入 `dependencies`，由验证者在宿主完成并先提交到 main。原 DEF-47（进程内 MCP 提案工具，V1.5）作废——提案走 MCP 就是 V1；DEF-47 改记 Worker 类型化消息与 Codex 的接入时点。

**后果**：M3-08h 按本决定重写 brief 后执行；`claude` 组合维持 provisional，M3-08h 合入后 Planner 复跑两遍（record / enforce）再认证，认证提交同时把 `launchBaseline.harnessVersion` 升到 2.1.312。架构图：验证者会话的 claude.ai 页面 "Axiom MCP 通道架构"（图 1 运行时拓扑、图 2 三种隧道对比、图 3 升级流程），项目镜像 `claude/m3-run-log-part2-v1.md` 引用。

## D85 · 修复循环只在它能修的事情上循环：模型写的验证命令有确定性边界，无效的计划命令不是候选的失败，Worker 的"无可修"是类型化结果，退出但未改动的候选必须结算 — ACCEPTED（Henry 2026-11-02："我同意你的建议"；验证者同日提议，依据三轮真实 harness 修复循环）

**背景**：2026-11-02 在 main `3bf4db8c84` 上用真实 harness 跑了三轮全链路修复循环（记录 `.axiom-work/verifications/M3-08-smoke-real-chain.md` "Fix loop with real harnesses"）。循环本身闭合（第 3 轮 T01：候选被准入后加入的仓库门判红 → `NEEDS_FIX` → 修复 Attempt 以 Candidate 为基线、上下文带失败摘录 → 补上两行头 → `VERIFIED`，首次提交到 VERIFIED 62 s），但四个修复 Attempt 合法地什么都没改之后永远没有被结算，Mission 静默停摆。两个缺陷有同一个根：**模型写的东西被当成了确定性事实**。(a) `resolveVerificationPlan` 把 Task 的 `requiredEvidence` 逐条当 shell 命令在宿主上执行（source=evidence），而 Planner 合同的最小示例写 `['Test results']`、schema 无描述——真实 Claude Planner 四轮里一轮写成散文（`"pnpm run verify:full output with exit code 0"`），pnpm 把多余的词接给 vitest 当文件过滤器、exit 1，三个正确的候选全部判红，而唯一的闸"批准计划"在 M3-09 之前根本看不到命令；(b) 修复 Worker 发现范围内无可改（失败在 `allowedPaths` 之外，或候选本来就对）时，它的结论只存在于报告正文里，控制平面看不见；headless 退出且树与 ACTIVE Candidate 相同时 `settleSubmission` 按 DEF-21 ⑥ 抛 `candidate_unchanged`——那条规则是给还活着的交互式 Worker 设计的（收到错误接着改）——退出路径不处理，watcher 停在 "deferred to recovery"，恢复对账每拍重抛，Attempt 永远 RUNNING；且 `resolveAttemptBaseline` 只看紧邻上一 Attempt，结算成失败后下一 Attempt 会退回集成基线丢掉仍有效的候选。备选方案与否决理由：让验证把 `requiredEvidence` 一律当描述、只跑 policy 的门——丢掉 Planner 对 Task 级检查的表达，M3-04b 的逐条验收映射正要用它；用启发式识别散文——不可判定，误伤合法的位置参数；允许无改动的退出"重新提交同一候选"——与 DEF-21 ⑥ 的初衷相反（验证不能靠重跑变绿），环境性重跑是 M3-05 的显式路径。

**决定**：
1. **底线（M3-08i）**：headless 通道退出且快照树等于 ACTIVE Candidate → 同一事务结算为失败 Attempt：`attempt.failed {reason: process_exited, evidence: exit_code, exitCode: 0, settlement: {kind: 'unchanged'}, candidate, reportArtifactId, reportSummary, limitations}`，走既有 retry / `BLOCKED(retry_budget_exhausted)` 规则并释放 Worker；`resolveAttemptBaseline` 越过 `settlement.kind = unchanged` 的 Attempt，继续仍 ACTIVE 且最新 FAIL 的 Candidate（基线带 `unchangedAttempts`）；下一次 ContextPackage 写明"Attempt N 未改动此 Candidate，其报告说：…"与"范围外就写进 limitations，不交空树"。任何 Attempt 都不允许"退出了但没人结算"（不变量 2）。DEF-21 ⑥ 收窄为终端通道：活着的 Worker 仍收到 `candidate_unchanged` 并可继续工作。
2. **合同（M3-08i 文字，M3-04b 结构）**：`requiredEvidence` 的每一项是验证从仓库根原样执行、须 exit 0 的 shell 命令——示例、规则句、`TaskSpecSchema.requiredEvidence.describe()` 同形（提示词 JSON Schema 与 `plan_propose` 输入 schema 同源）；期望与描述写进 `acceptanceCriteria`。字段的改名 / 重构（`verificationCommands`，或随逐条验收映射改为 `acceptanceCriteria[].commands`，`requiredEvidence` 留给人或 Reviewer 看的证据）随 M3-04b 做，持久化 schema 带兼容读取。
3. **模型写的验证命令有确定性边界（M3-08i）**：policy `verificationRules.evidenceCommands.allowedPrograms`（默认常见包管理器与测试运行器；policy 自己的 `setupCommands` / `repositoryGates` 用到的程序永远允许）；每项一条命令、不得含 `;`、`&&`、`||`、`|`、重定向、反引号、`$(`；在 `plan.propose` 与 `REQUEST_SUBTASK` 校验，不合格作为 `plan_invalid {errors: [{code: evidence_command_invalid, path}]}` 同回合退回 Planner（D84 的 MCP 通道让它当场改）。边界约束的是形状与程序，不是能力——能力边界是验证沙盒（M3-10 / DEF-46）；人看见命令靠 M3-09 的计划卡。不做启发式散文识别。
4. **无效的计划命令不是候选的失败（M3-08i）**：evidence 来源的命令失败且输出命中 `verificationRules.planInvalidPatterns`（默认：pnpm / npm 的缺脚本错误、vitest 无匹配测试文件、未知命令）→ check `inconclusive(plan_invalid)` → verdict `INCONCLUSIVE(plan_invalid)`、escalation human，Task 停在 `VERIFYING` 交人处置（M3-05），不进修复循环——Worker 修不了计划。其他 check 的真失败仍优先判 FAIL。setup / gate（用户写的）不适用，保持 `environment` / `fail`。
5. **Worker 的"无可修"是类型化结果（M3-04b，D82 ③ 的具体形态）**：无界面报告加 `outcome: submitted | no_change | blocked` 与原因（`blocked_by_scope{paths}`、`candidate_already_correct`、`cannot_reproduce`）；控制平面按原因确定性路由：`blocked_by_scope` → Task `BLOCKED(scope)` 待处理项（人扩范围 = MINOR_ADJUSTMENT 后再起 Attempt，不烧重试）；`candidate_already_correct` → 待处理项交人复核验证计划（确定性 FAIL 不被 LLM 推翻；人改计划后对同一候选重验，M3-05 的显式路径）；未声明却没改 → 按第 1 条。**自动重试只给 Worker 有可能修好的失败；声明了 `no_change` 的不自动重试。**
6. **M3-09**：计划卡把每个 Task 的验证命令原样列出供批准。

**后果**：M3-08i brief 按本决定修订（交付物 5 / 6 为第 3 / 4 条）；M3-04b 行加第 2 / 5 条，M3-09 行加第 6 条；D68 的 verdict 原因词汇加 `plan_invalid`，`settlement.kind` 加 `unchanged`；DEF-21 ⑥ 登记收窄；M3-08i 合入后，全链路冒烟撤掉第 3 轮的 Goal 约束变通（`chain-config.json.goalConstraintWorkaround`），门改为整轮准入完成后再加入，再跑一次 codex / claude 两家的注入门链路看三个根都闭环。

**修订（2026-11-03，已批准：Henry "同意"；验证者提议，M3-04b 合入后）**：第 2 条改为——`requiredEvidence` **不改名、也不改回给人看的散文证据，而是退役**：证明方式挂到每一条验收标准上，`acceptanceCriteria[]` 从字符串变成 `{text, check}`，`check.kind` 为 `command`（一条精确的 shell 命令，第 3 条的确定性边界原样套用）、`artifact`（提交须引用一个可读非空的 Artifact，M3-03b 的非代码路径变成显式声明）或 `human`（机器证不了，确定性检查全过后判 `INCONCLUSIVE(acceptance_human)` 交人，M3-05 的处置）。新提案里出现 `requiredEvidence` 一律 `plan_invalid(required_evidence_retired)` 同回合退回 Planner；已持久化的旧计划 / Task spec 走兼容读取（`resolveAcceptance`：字符串标准 = `human`，旧命令表 = 追加的 `command` 标准），不做数据迁移。理由：缺陷 A 的根子是"证据"一词同时问"验证跑什么"和"人看什么"；两列散文 + 命令之间没有链接，逐条验收、计划卡上"哪条标准有人证"、完成报告的逐条证据都需要这条链接，与其并存两个放命令的地方，不如只留一个事实。后果：M3-04b-2 实现（合同、Planner 契约与校验、按标准的验证计划与 `verdictDetail.acceptance[]`、下一次上下文的逐条状态与"自 Attempt k 起持续"、CLI / 计划审查面板、e2e、文档）；仓库级回归门仍在策略的 `repositoryGates`；"代码 Task 至少一条 command 标准"之类的策略规则留待之后；D68 的 verdict 原因词汇加 `acceptance_human`。

## D86 · 护城河 = 验证与集成的确定性治理：M4 定位为"agent 的 merge queue"、交付物是可审计的证据链、治理默认安静、以四个指标与公开基准为准绳 — ACCEPTED（Henry 2026-11-04："四件事都批准同意"；验证者同日提议，依据 `claude/t3code-review-v1.md` 与 `claude/moat-strategy-v1.md`）

**背景**：2026-11-04 评估了 T3 Code（pingdotgg/t3code，T3 Tools / Theo Browne，MIT，2026-02 公开；29.6k star、7.9k fork、7,435 次提交、约 110 万行、1,827 个测试文件、11 个 harness、Web / 桌面 / iOS / Android）。结论：它是（更强的）Orca 那一层——线程中心的 harness 控制面，没有 Goal / 计划 / Task DAG / 独立验证 / 集成队列 / 证据化完成，完成要么是回合结束、PR 合并，要么是 `/goal` 让模型"自己判断目标达成"；但它在执行层的工程纪律（一事务提交事件 + 投影 + 收据 + 副作用 outbox、重启续作、capability 旗与降级策略、回放式测试、lint 化测试纪律）、provider 广度、远程架构和速度上远超我们现在的内核基础，并正在自下而上长出编排功能（`delegate_task`、`/goal`、定时任务、PR 监视）。Henry 问如何把"验证与集成的确定性治理"做成竞品难以企及的护城河。方案（`claude/moat-strategy-v1.md`）把护城河分四层：对象模型（线程中心产品要得到它必须重写数据模型）、证据工件（能交给第三方、被工具消费的格式）、无人值守下的可靠性（人不在时只做三件事：交付验证过的结果、精确停在需要人的地方、把自己恢复回来）、累积的数据（flaky、必需检查、语义冲突、harness 可信度——只有记录证据的人才有）。

**决定**：
1. **定位句**（写进 PROJECT_CHARTER §1 与 §14）：M4 的 Integration Queue 对外叫 **"agent 的 merge queue"**——单一集成权威、按验证通过顺序入队、合并树回归、语义冲突预测（DEF-5）、失败退回 NEEDS_FIX 带证据；Axiom 的交付物是**可审计的证据链**（候选哈希、命令与工具版本、逐条验收标准的结果、合并树回归、批准、决策，一条链到提升的提交），PR 只是交付格式。
2. **新登记六项**：① **验证可复现**（M3-10）——验证记录带工具版本、环境描述哈希（DEF-20 ③）、候选哈希；`axiom verification replay <runId>` 用同一候选与环境重跑，verdict 不一致即进 flaky / 漂移账本；② **flaky 与必需检查账本**（M3-10 记录，V1.5 学习，DEF-33 / DEF-5）——同一失败名在不同候选上反复出现又自愈 → flaky 候选交人确认（D68 的 `knownFlaky` 从手填变成学出来）；每仓库"真正该跑的检查"从验证历史与影响面推导，先跑最小相关集再跑必需门；③ **`waitingOn` 投影**（M3-09）——每个非运行态 Task 有确定性的"在等什么"（依赖 / 问题 / 审批 / 预算 / 验证队列 / 集成队列 / 人工处置），"你不在时"摘要（DEF-22 ⑥）与待处理项排序（DEF-22 ⑮ (2)）从它派生；④ **证据格式对外 + 导出**（M4）——VerificationRun / IntegrationBatch / CompletionReport 定义成公开、版本化、机器可校验的格式（JSON + Markdown 渲染），带验证者身份与候选哈希，可导出、可在仓库归档；集成批次的证据写进 PR 正文的固定区块；V2 再评估对齐供应链 attestation（in-toto / SLSA 一类）；⑤ **公开基准**（V1.5，DEF-33）——在 fixture 仓库上定义一组 Goal，公开跑法与证据目录，按第 ⑥ 项的指标出数；⑥ **四个指标**（DEF-33 / DEF-9）——误放行率（VERIFIED 后在合并树或后续 Task 中被证明有缺陷的候选占比）、无人值守完成率（计划批准到完成，除 policy 要求的 Approval 外无人工干预的占比）、证据覆盖率（有确定性证据的验收标准 / 全部）、合并树回归捕获率（单 worktree 全绿但合并树红的候选数），辅以 time-to-human；先在 fixture 与真实冒烟上量。
3. **STYLEGUIDE 三原则**（写进 STYLEGUIDE UX rules，作为 M3-09 brief 的验收口径）：**没有证据就没有绿色**——VERIFIED / INTEGRATED 的每个绿点一键展开到验证记录（逐条标准、命令、输出摘录、合并树回归），SUBMITTED 永远是"已提交，待验证"；**每个状态都有原因**——`waitingOn`、拒绝码、verdict reason 原样可读，不翻译成"出了点问题"；**安静**——没有事需要人时不弹任何东西，需要人时一条待处理项说清做什么、为什么、不做会怎样。
4. **目标客群**：护城河在需要无人值守、可审计交付的团队那里最值钱，个人开发者更在意速度；V1 仍按单个本地用户、单项目做（章程 §13 的 Primary User 不变），治理默认安静；M3-09 之后的宣传与基准朝团队与可审计交付。

**不做**：不比 harness 数量、UI 打磨、手机功能（Orca 层，按 D55 逐步替换，T3 的服务端边界作为参照设计）；Reviewer / Decision Engine 不成为 verdict 来源（不变量 7、10）；治理不做成重流程——证据是免费的副产品，不是额外步骤；V1 不做签名 / attestation 对齐。

**后果**：PROJECT_CHARTER §1 加护城河段、§11 加四个指标、§13 加目标客群、§14 补交付物；STYLEGUIDE UX rules 加第 4 条；M3.md 的 M3-09 行加 `waitingOn` 投影与三原则验收、M3-10 行加验证可复现与账本记录；DEF-33 加公开基准与四指标、DEF-9 加指标来源、DEF-22 ⑥ ⑮ (2) 注明从 `waitingOn` 派生、DEF-5 注明账本的最小检查集推导；M4 计划定稿时以"agent 的 merge queue + 证据格式与导出 + CompletionReport"为核心交付。节奏不变：M3-05 → M3-06 → M3-09 → M3-10 → M4 → M5。T3 评估提出的 DEF-48（执行层工程纪律：持久化副作用 outbox、回放式 harness 测试、能力旗与降级策略、lint 化纪律与上下文预算 ratchet）及并入既有 DEF 的各项（`claude/t3code-review-v1.md` §6）另行确认。

**修订（2026-11-13，验证者的细则，M3-09-1 brief `.axiom-work/briefs/M3-09-1.md`；随 M3-09 的拆分向 Henry 报告，Henry 可推翻）**：第 2 条 ③ 的 `waitingOn` 投影落成一张首匹配表。顺序沿用 `docs/plans/M3.md` 已记的"依赖 → 问题 → 审批 → 预算 → 验证队列 → 集成队列 → 人工处置 → 运行中"，另加三种使它覆盖每个 Task：`none`（已集成或已取消，不等任何东西）、`mission`（Task 还没开始而 Mission 不在 EXECUTING——等批准计划、等开始、已暂停、已阻塞——排在依赖之前）、`admission`（什么都不缺、只等调度：退避未到点、并发名额、没有可用的 provider、下一轮；排在预算之后）。每个值带 Control Plane 自己的原因码与 `person`（只有人动手才能往下走）。① 表把需要人的事排在前面，调度器先查预算与退避再查问题；同一个 Task 同时被几件事挡住时两边说的可以不同，这是有意的，不去对齐；只被一件事挡住时原因码就是调度器的词。② 投影是纯读：不写、不排程、不迁移阶段，每次调用现算，不存。③ 待处理项视图 `axiom.mission.pending` 从同一份投影派生，九种：Mission 自身、计划待批、问题、人工审查、被挡住的 Task、子任务请求、后续建议、停滞通知、监工升档提议；每项带原因、它挡住几个未完成的 Task（自己加全部下游）、此刻 Control Plane 会接受的桌面调用（每类一个固定集合，按 Mission 状态、Task 阶段、最新验证 run 过滤）；排序：挡路的在前，挡得多的在前，再按种类、等待起点；已终结的 Task 留下的问题不列（DEF-22 ⑮ (2) 的"失效项归档"）。不变量：凡 `person` 为真的 Task 都被一条挡路的待处理项覆盖（等 Approval 的除外，M4）。④ 已知的口子，留给后面几段：停滞通知与被阻塞的 Mission 今天只能取消（没有只停一次 Attempt 的调用；Mission 的预算变更等 M4 的 Approval）；"没有可用的 provider"读的是上一次拒绝的审计，账号加回来或冷却到点后不会自己触发下一轮；Mission 的状态只决定还没开始的 Task 在等什么。

**修订（2026-11-14，已批准：Henry 2026-11-14："LobeHub 那两件我同意"；验证者同日提议，依据 `claude/lobehub-review-v1.md` §5）**：评估了 LobeHub（lobehub/lobehub，LobeHub Community License，83.6k star、15,481 次提交；Agent Tasks 2026-05 GA、Delivery checks 2026-06 上线、Agent Goals 仍只有开发文档）。它的 Agent Goals + Tasks + Verify 与 Axiom 的控制平面是同一副骨架（目标 → 带依赖的任务图 → 一次次尝试 → 验收 → 人的闸口；服务端校验模型提交的窄 schema 计划、行锁回执、服务端强制预算），所以本条"背景"里四层护城河的第一层（对象模型）对它不成立，证据工件、无人值守的可靠性与累积的数据三层它也都在做。差别在信任模型：它的三种验证者（`program | agent | llm`）今天都落在模型或人身上，`program` 没有原生运行器，证据由干活的一方采集，终点是人在 GitHub 上合并 PR，没有集成队列与合并树回归。**决定**：① 护城河的核心表述改为三样，按此顺序：**verdict 不经模型**（验证由 Control Plane 在不可变候选上重跑命令得出，任何模型推不翻确定性 FAIL；D82 ⑤，不变量 4、7）、**agent 的 merge queue**（第 1 条，M4）、**本地优先**（仓库内容、证据与审计不出本机，自带订阅，没有服务端）；对象模型是前提，不再单列为壁垒。② 第 2 条 ① "验证可复现"从 M3-10 的一项登记升为核心表述——Axiom 的证据是"任何人拿同一个候选和环境重跑会得到同一个 verdict"；验证记录里的工具版本、环境描述哈希、候选哈希与 `axiom verification replay` 仍在 M3-10 落地，不得从 V1 拿掉。③ 定位句加"本地优先"（PROJECT_CHARTER §1 护城河段）。④ 节奏改为 M3-09-3b-1 → 3b-2 → 3c → M3-09-4 → M3-09-5 → M3-10 → M4 → M3-09-6（对话外壳，D71）→ M3-09-7（只读记分卡，D80）：后两段不是闭环所需，编号不变，挪到 M4 之后（与 M5 的先后在 M4 计划定稿时定）；M3 的出口不含这两段，D71 的 V1 形态与 D80 的只读记分卡仍在 V1 之内。**不做**不变：不比广度（渠道、市场、provider 数量），模型评审不进 verdict（DEF-40 的意见只能收敛 `INCONCLUSIVE`）；LobeHub 的许可证规定分发衍生作品须另取商业许可，只借规则，不取代码与提示词。可借鉴的十三条及其落点见评估文档 §3，其中的登记建议（新 DEF-51 等）另行确认。**后果**：PROJECT_CHARTER §1 护城河段补一句并更新日期；`docs/plans/M3.md` 的 M3-09 行与顺序行按 ④ 改；DEF-9 的状态栏注明记分卡随 M3-09-7 排到 M4 之后。

**修订（2026-11-15，D89，已批准；Henry："1，2都同意，之前的六件事也批准"）**：2026-11-14 修订行 ④ 定的节奏由 D89 取代——M3 功能冻结，只放行 M3-09-4b-2 与 M3-09-4c-1，然后 M4-0 → M4-1 → M4-2 → 0.1.0 所需的最小集合；0.1 之后的顺序由上手的发现决定。同一修订行里"验证可复现不得从 V1 拿掉"与"D71 的 V1 形态、D80 的只读记分卡仍在 V1 之内"不变。

## D87 · 依赖方向与端口：Control Plane 是以权威核为主干的端口—适配器结构；副作用只经持久化 outbox，harness 能力旗是适配器的入口合同，边界由 lint 与契约测试守住 — ACCEPTED（Henry 2026-11-05："我同意，可以写入 DEFERRED / DECISION_LOG"；验证者同日提议，`claude/def-48-architecture-v1.md`）

**背景**：T3 Code 评估（D86 背景）之后，Henry 提出把 DEF-48（执行层工程纪律）做成"以护城河为中心的模块化，围绕中心向外开发，以后有新功能可以随时添加"。验证者的修正有三点：圆心是**权威核**（对象模型 + 生命周期状态机 + 策略 + 证据模型），不是验证与集成这两个功能——它们是核里最值钱的两个服务，当圆心反而让调度、上下文、消息、恢复都得"围绕验证"组织；模块化靠合同、端口、单一副作用出口与机械守卫，不靠目录或插件系统（T3 自己的设计文档也写着"除非有文档化的需求，不要加通用事件总线"）；"随时加功能"的保障是改动不碰权威规则——新功能是核里的新服务 + 新的 effect 种类，或一个新适配器；状态机与合同形状的改动永远是 Decision + 迁移 + 兼容读取。

**决定**：
1. **四圈，依赖只能向内**：圈 0 合同（`src/shared/axiom-contract/`：schema、id、错误码、stage 词汇、mutations 清单；新增 effect 种类、harness 能力旗 schema、证据导出格式）→ 圈 1 权威核（`src/main/axiom/` 的 mission-controller / scheduler / admission / verification / integration / messaging / context-builder / recovery / authority / policy / db stores、DecisionEngine 接口与 RulesEngine 基线）→ 圈 2 端口（核拥有的接口 + 契约测试：`DispatchHost`、`WorkspaceHost`、`MessageTransport`、`HarnessAdapter`、`VerificationRunner`、`SourceControlHost`、`DecisionEngine`、`CodeIntelligence`、`EvidenceExporter`；`kernel-contract/` 的六个测试是契约测试的雏形）→ 圈 3 适配器（Orca 内核适配、RPC `runtime/rpc/methods/axiom/`、CLI、renderer、MCP 服务器、Jev、CodeGraph、源码托管、导出器）→ 圈 4 宿主（Orca 的 PTY / daemon / git / SSH / relay / 账号）。两条规则：**向内**（外圈可以 import 内圈，内圈不能 import 外圈）；**出口唯一**（核只通过 outbox 产生副作用、只通过端口读外界）。
2. **DEF-48 的四项是这个结构的四根梁**：① 持久化副作用 outbox——effect 种类在圈 0，outbox 表与租约 / 有界重试 / 重启后退役绑在死进程上的条目 / 续作在圈 1，执行器在圈 3；命令事务 = 审计 + 投影 + 收据 + outbox 一起提交，执行器只在提交后取租约；新副作用 = 一个 kind + 一个执行器，不再加 Scheduler tick、reactor 或 `deferred to recovery` 这类隐式路径；② harness 能力旗 + 每功能降级策略——`HarnessAdapter` 的入口合同，会话开始时发出（终止信号强 / 弱 / 无、能否插话、审批回调是否活着、能否恢复、支持的姿态…），核的 policy 按旗决定路由与降级，没有证据的旗默认关，D57 认证矩阵从文档变成数据、冒烟逐旗证明，`axiom doctor harness` 读同一份；③ 回放式 harness 测试——真实冒烟录下的帧按 harness 版本钉成 fixture，经真实适配器与核跑一遍、断言审计 / 投影 / outbox，`kernel-contract/` 守 Orca 侧，升级 = 重录 + diff；④ lint 门禁 + 预算 ratchet——sidecar 里反复出现的边界 grep（内核不 import Axiom、核不 import renderer / CLI、`src/main/runtime` 只在 `rpc/methods/axiom/` 接入、新 RPC 必须登记 caller-authority 与 mutations、Decision Engine 不被核心依赖）进 `pnpm lint`，`.axiom-work/upstream-3-seams.tsv` 的接缝清单变成核可 import 内核模块的白名单、只收不放，preamble / AGENTS.md 节 / MCP 工具列表 / ContextPackage 各节字节数做 ratchet。
3. **不做**：插件系统、通用事件总线、注册表式钩子；只有一个实现的端口的预先抽象（Orca 子系统的端口只在 D55 路线图点名替换或第二个实现出现时抽——`MessageTransport` 现在就抽，mailbox 与 MCP 已是两个实现；`DispatchHost` 等到 M3-06 需要时再抽）；大爆炸重构（不搬目录、不改名；每个 brief 顺手把碰到的接缝收到端口后面，白名单只收不放）；为模块化放松权威规则。
4. **落地**（不打乱 M3-05 → M3-06 → M3-09 → M3-10 → M4 → M5）：M3-06 outbox v0（`attempt.dispatch`、`verification.enqueue`）+ `interrupted(usage_limit)` 续作为 outbox 条目 + `MessageTransport` 端口；M3-10 lint v0 + ratchet + capability schema v0（codex / claude）+ doctor 读取 + 回放 fixture v0（从 M3-08 冒烟日志抽一条 codex app-server 帧序列，跑 M3-08i / M3-04b 的结算逻辑）；M4 集成与交付的副作用从第一天走 outbox，`SourceControlHost` 与 `EvidenceExporter` 按端口从零写；V1.5 fixture 覆盖全部 stub 场景并退役重复的 stub、按 DEF-7 逐个把 Orca 子系统收到端口后面。
5. **文档**：ARCHITECTURE §4 新增 §4.7"依赖方向与端口"（随本决定写入；M3-10 文档收缩时与 §4.4 / §4.5 对账）。Constitution 不改——它已经要求"所有权威变更经校验的 Control Plane API"与"一个对象一个权威生命周期"。

**后果**：DEF-48 登记（触发点如第 4 条）；DEFERRED 的 DEF-7 / DEF-12 / DEF-14 / DEF-22 / DEF-27 / DEF-28 / DEF-33 / DEF-34 / DEF-37 / DEF-47 加 T3 评估（`claude/t3code-review-v1.md` §6）的并入项；D63 加审批桥约束句；M3.md 的 M3-06 / M3-10 行加 DEF-48 切片；M3-06 brief 须回答"provider_recovery 续作是同一 Attempt 的第二次 dispatch 还是新 Attempt"（Attempt 身份与 dispatch id 的分离，T3 评估 §3 #15）。

**修订（2026-11-09，M3-06 brief 定稿时，验证者提议；Henry 2026-11-09："我同意你的意见"）**：① 第 4 条里 M3-06 的三件事拆成三段——**M3-06** = outbox v0（`attempt.dispatch`、`verification.enqueue`），**M3-06-2** = `interrupted` 的结算与到点续作（outbox 的 `Later` 条目），**M3-06-3** = 规则监工（出口 8，不属本决定）。② **`MessageTransport` 端口从 M3-06 移到 M3-10，随 DEF-47 一起抽**——第 3 条括号里的"mailbox 与 MCP 已是两个实现"与代码不符：Axiom 的 MCP 服务器今天只暴露 `plan_propose`（提案命令，不是消息传输），类型化消息只有内核邮箱一种传输；第二种传输要到 DEF-47 把 Worker 的类型化消息搬上 MCP 才出现，按第 3 条自己的规则届时再抽。③ `DispatchHost` 在 M3-06 不单独成接口：Scheduler 不再持有 launcher，圈 0 的 `attempt.dispatch` kind + 执行器登记就是那条接缝（第 3 条写的是"等到 M3-06 需要时再抽"，M3-06 不需要）。④ 后果段要求 brief 回答的问题：**续作是新 Attempt（seq + 1）**，Attempt 与 dispatch 一一对应、dispatch id 即 attempt id 不变（`attempt_bindings (task, seq)` 只有一个 dispatch，内核把重试建模为新的 dispatch context）；被打断的 Attempt 的后继从哪里开始（同一基线重来 / 接着在途工作做）另行讨论，M3-06-2 的 brief 之前定。

**修订（2026-11-09，D88）**：上一条修订行 ④ 留下的"被打断的 Attempt 的后继从哪里开始"已定——保全工作树、后继从快照接着做，探测通过后可恢复原 harness 会话；M3-06-2 因此拆成 M3-06-2a / M3-06-2b（探测通过加 M3-06-2c）。见 D88。

**修订（2026-11-30，Henry："可以，第 45 件按改简单后的 B、第 46 件按 A"；待定事项 `claude/decisions-pending-2026-11-30-v1.md` 第 46 件）**：第 4 条“M4 集成与交付的副作用从第一天走 outbox，`SourceControlHost` 与 `EvidenceExporter` 按端口从零写”里交付的那一半，0.1 改为：推送（REMOTE-2a）与开 PR（REMOTE-2b）都在 `axiom.mission.deliver` 这一次调用里完成，不经 outbox，也不抽 `SourceControlHost` 端口；两步都能安全地重做——推送没有被确认时用同一张批准单再交付一次，开 PR 时那条分支已有的复用——进程中断后由人再交付一次接上。交付的 outbox 条目、`SourceControlHost` 端口与重启后的自动恢复放到 0.1 之后一起做。集成（M4-1、M4-2）的副作用仍走 outbox，不变。

## D88 · 被打断的 Attempt 不从头重来：预防、保全、接着做、原会话续上，建在不改的 Orca 底座上；规则监工按阈值的出处定默认档、观察期自动对账、先保全再停 — ACCEPTED（Henry 2026-11-09："同意"、"3的三处修改也批准"；验证者同日提议，`claude/interrupted-continuation-discussion-v1.md`）

**背景**：M3-06 brief 留下两处待定——② 被打断的 Attempt 的后继从哪里开始（D87 修订行 ④），③ 规则监工怎么上线。Henry 对 ② 问"选择A代价是不是之前的工作作废，同时之前使用的token也浪费了？有没有办法比如worker share memory，或者你是否有更好的解决方法？"，对 ③ 问有没有更优的做法，随后让复查先前评估过的项目，并问"基于我们现在的orca底座不修改，还是在orca底座的基础上使用T3 code做提升？"。查到的事实：今天的行为就是"同一基线重来"，还更差一点——无界面 Worker 没交结果就退出 → `interrupted` 或 failed → `NEEDS_FIX` → 立刻 `READY(retry)`，计入 `maxAttempts`、没有等待，被打断的修复 Attempt 丢掉候选基线；但被打断时什么都没销毁——Attempt 的工作树 Axiom 不删，harness 的会话记录在 Axiom 管的账号目录里，`providerSessionId` 已在审计里；宿主已有"把工作树拍成不可变提交"（`snapshotCandidate`）与"从非集成基线起步"（修复 Attempt）两套机制；两家 harness 的无界面模式都有官方的会话恢复；Orca 内核已有按账号的限额服务（`src/main/rate-limits/`）与用量上限判定器（`ClaudeUsageLimits` / `CodexUsageLimits`）。T3 Code、Orca 原生聊天、Super-agent、AICU-Graph、Ekko Studio 五个互不相干的系统做法一致：同一会话、同一工作目录、记成一次新的运行，恢复失败退到新会话 + 重建的上下文；没有一家因为"安静了一会儿"自动杀掉在干活的 agent，也没有一家强制 token 预算。验证者对 ② 的答复是"Orca 底座不改，T3 Code 只借规则；M3-06-2 拆成 2a / 2b，探测通过再加 2c"——Henry："同意"；对 ③ 提出三处修改（下文第 9 条）——Henry："3的三处修改也批准"。

**决定**：
1. **四层，逐层保住更多**：**预防**——账号撞到限额后，在重置时间之前不再往它身上派新 Attempt（账号级冷却，不只是那一个 Task 退避）；"接近上限时先停止放行"按配速（已用比例对窗口已过比例）判断，可选。**保全**——任何没有 Submission 就结束的 Attempt（被打断、失败、被监工停止），结算前把工作树拍成不可变提交（复用既有快照例程；拍不了记"缺失 + 原因"），会话 id、已知用量、最后一条消息摘录进审计。**接着做**——后继 Attempt（新会话）从这个快照起步，上下文写明被什么打断、留下了哪些改动、"先复核再继续"。**原会话续上**——同一 harness、会话记录还在、工作树等于快照时，后继 Attempt 恢复原 harness 会话、只补一句续作提示；先由验证者用真实 harness 探测，证据干净才进 V1（M3-06-2c），否则随能力旗进 V1.5。
2. **选哪一层是确定性的表，不让模型挑**：外因打断（配额、认证、provider 故障、宿主重启 / 被杀）→ 原会话续上，条件不满足 → 接着做；监工停止（超时、停滞、token 预算）→ 接着做，并标"上一次的轨迹可疑，先复核"；外因打断但会话已经很长、或失败出在会话内容里（上下文溢出、输入不被支持）→ 接着做；快照为空、越出 `allowedPaths` 或拍不了 → 从被打断的 Attempt 自己的起点重来（今天的行为，基线回溯越过它）。每次选择写审计（策略 + 原因）。
3. **不变的**：续作是新 Attempt（seq + 1），Attempt 与 dispatch 一一对应（D87 修订行 ④）；快照不是候选——最终候选照常整份过独立验证，范围门、篡改门不放松，确定性 FAIL 不可推翻；外因打断不计入 `maxAttempts`、按重置时间或 1 / 5 / 15 分钟退避、连续三次 → `BLOCKED(environment)` 交人（D68 第 1 条）；监工停止照旧计入 `maxAttempts`。
4. **自动续作的护栏**：人停掉的不续；在等人（待处理项、未答的问题、Approval）的不续；之后已有更新工作的不续；一条链最多续三次；同一次失败只续一次（幂等键含失败的 Attempt 与重置时间）；重置时间不晚于失败时刻的不续；多个窗口同时拒绝时等最晚的那个重置。
5. **判定以结构化字段为主，既有的错误文本匹配只作兜底**：失败原因记为 `usage_limit | provider_error | transport_error | permission_error | validation_error | unknown` + 是否可重试 + 重置时间；不读助手的文字。
6. **建在不改的 Orca 底座上，T3 Code 只借规则**：预防与分类经窄适配器读内核现成的限额状态与 `ClaudeUsageLimits`，不在 Axiom 里另写一套解析；新增的内核 import 接缝在 brief 里点名并进接缝清单（D87 第 2 条 ④，只收不放）；M3-06-2a 的 brief 定稿前先核实内核限额服务是否覆盖 Mission 用的受管账号、在 Axiom 构建里是否启动。T3 Code 的恢复逻辑长在它自己的事件溯源编排器上、数据模型不同形，叠成中间层会出现两个生命周期权威（不变量 6），还要跟它的发版节奏——11 月 4 日评估定的"不换底座、不当多路复用器"不变。任何需要改内核的做法（含原会话续上接管旧工作树，若探测表明需要）另起内核 Decision（D56 流程）。
7. **交给后继的是真实记录与指针，不是模型写的摘要**：宿主按预算挑原任务全文、最近的消息、命令与结果、改过的文件名，附可回查的 Artifact 引用；工作树本身就是"上一版产出"，只给指针；Worker 留了笔记就附上、标为线索，没有也不阻塞。续作提示带两条告诫：被切断的动作可能已经生效或仍在运行，重复有副作用的动作之前先确认；先看工作目录与 git 历史。提示文字自己写，不搬别家的。
8. **"Worker 共享记忆"的边界**：要传下去的是同一个 Task 前后两次 Attempt 之间的记忆（第 1 条的后两层），载体是 harness 的会话记录与工作树，Axiom 只保全、定位、交接。Worker 之间的自由共享记忆不做——ContextPackage 要内容寻址、可复现，没经验证的判断不该变成另一个 Worker 的前提；跨 Task 的经验复用仍按 DEF-17 / DEF-32。
9. **规则监工（③ 的三处修改）**：(a) **默认档按阈值的出处定，不按规则的新旧**——人明确设的上限（`maxRuntimeMinutes`、设了的话还有 token 预算）是预算，直接 `auto`；系统自己猜的阈值（多久没输出算停滞）先 `observe`；没设 token 预算就没有那条规则，不替人编一个数。(b) **观察期自动对账，系统提议升档**——`observe` 记"本来会在 T 时刻停"，该 Attempt 结算时 Control Plane 补一条"后来实际怎样"（后来通过验证 → 误伤；仍超时 / 失败 → 命中，本来能省多少分钟与 token），按规则汇成只读的证据表；达到门槛时系统生成一条待处理项"建议把 X 升为自动"并附表，升档仍由人批准（DEF-35）。(c) **先保全再停**——停之前先拍快照，先给 harness 一次收尾的机会（SIGINT）再终止（SIGTERM），后继按第 2 条接着做；经内核现有的 worker / 终端接口做，做不到"先收尾"就保全后直接终止，由 M3-06-3 的 brief 核实。另：**停滞**的第一档自动动作是一条待处理项，再下一档才是停；阈值取正常节奏的两倍，正常节奏用通过验证的 Attempt 里实测的最大事件间隔。
10. **如实的限制**：token 预算在 V1 只能中途拦住 Claude 的 Worker（逐回合用量在事件流里）；Codex `exec --json` 的用量只在回合结束时出现一次，只能事后记账、由运行时长兜底（DEF-13 ②）。停滞用事件文件的最后写入时间判断，V1 只设一个阈值。不做 LLM / Jev 分类（D82）。

**备选**：(a) 同一基线重来（今天的行为）——在途改动与已花的 token 全部作废；(b) 一律在原工作树、原会话上续——卡住或被污染的会话会原样再失败，且还没有探测证据；(c) 把 T3 Code 叠在 Orca 之上做提升——见第 6 条；(d) Worker 之间的共享黑板——见第 8 条；(e) 监工规则一律 `observe` 或一律 `auto`——前者让人设的预算不被执行，后者让系统猜的阈值误停在干活的 Worker。

**理由**：被打断时东西都还在，缺的只是把它交给后继；所需零件 Orca 与 Axiom 都已有，只改 Axiom 这一层；五家的做法收敛到同一条阶梯。先把"停"变便宜，自动档的误伤才只值几分钟加一次重读。

**后果**：M3-06-2 拆成 **M3-06-2a**（分类、等待与预防）与 **M3-06-2b**（保全与接着做）；探测（验证者，冒烟账号，只记非账号信息，开跑前向 Henry 报具体范围）通过后加 **M3-06-2c**（原会话续上）；M3-06-3 按第 9、10 条写；M3 出口 8 的"停滞 → 停止进程"按第 9 条改；D60、D64、D68、D87 各加修订行；DEFERRED 的 DEF-13 / DEF-22 / DEF-35 / DEF-48 加注；M3-09 多两处可见性（被打断 / 续作的状态、监工的证据表）；术语表随各 Task 更新。数值（升档门槛、摘录预算、冷却何时解除、停滞阈值的初值）由各自的 brief 提出并写进 policy 默认值，细则以 `claude/interrupted-continuation-discussion-v1.md` §2、§3、§7.3 为输入。

**取代规则**：M3-06-2c 是否进 V1 以修订行记录并附探测证据；需要改内核的做法另起内核 Decision；某条规则的升档是人的批准（DEF-35），不是 Decision。

**修订（2026-11-10，探测证据 `.axiom-work/verifications/M3-06-2-resume-probe.md`；Henry："同意"）**：① 第 1 条的条件已满足——两家 harness 被打断的会话在 Axiom 的启动参数下都能续上（Claude Code 2.1.312：SIGTERM / SIGINT 之后；Codex 0.163.0：SIGTERM / SIGKILL 之后；会话 id 不变、对话记得、换一个目录恢复也成立），**M3-06-2c 进 V1**。内核一侧"在旧工作树上起新 dispatch"不在探测范围内，由 2c 的 brief 读代码核实，需要改内核时仍先走 D56。② 第 6 条"预防与分类经窄适配器读内核现成的限额状态"里，**Codex 重置时间的来源改为 Worker 自己的 rollout 文件**（每次模型调用后都有限额窗口与重置时间，零出站），仍交内核现成的 `CodexUsageLimits` 解释，Axiom 不另写判定；只取窗口 / 重置 / 是否撞限，不落任何账号状态或标识；rollout 不参与判类（类别仍由既有的文本规则给出）；不读内核轮询快照、不触发刷新、不记 provider 激活——出站口径不变，"Mission 算不算 provider 激活"不必为此回答。真正撞上限时 rollout 的取值没有在真实账号上观察到，读不到时保持 M3-06-2a 的阶梯。账号级冷却（不依赖本行）已随 M3-06-2a-2 落地；Codex 的重置时间随 M3-06-2a-3 落地——答复到达时 M3-06-2a-2 的 attempt 已经启动。

**修订（2026-11-11，探测证据 `.axiom-work/verifications/M3-06-2b-2-recovery-probe.md`；Henry："同意"）**：第 9 条 (c) 的顺序由"先保全再停——停之前先拍快照"改为**先停稳、再保全、再结算**：先停（经内核现有的停止接口，能给收尾机会就给）→ 确认进程不在了 → 保全 → 结算；内核回报"不确定是否停掉"时既不保全也不结算，等确认后再做。理由：每个 Attempt 的保全快照只建一次（M3-06-2b 的只建不改），先拍的那份会把 Worker 之后写的东西——包括特意留给它的收尾——挡在外面；快照只是磁盘的副本，停 Worker 不删工作树，晚拍不丢东西；工作树不再变化之后才拍，崩溃后重拍得到同一份。同日探测（真实 Electron，被扣住的无界面 Worker，Task 运行时长 3 秒）：到点后的第一个对账周期内核回报 `stopped`，包装 shell、harness 进程与写事件文件的 `tee` 全部退出，没有写 exit 标记，工作树与其中未提交的文件原样留下。第 1 条"结算前把工作树拍成不可变提交"相应读作"宿主确认其进程已经不在之后、结算之前"。两处如实的边界：① 按现有规则（内核拒绝第二次停止），停止回执为"不确定"的 Attempt 等不到事后的确认，只会在容忍期后被放弃；放弃不证明进程退出，V1 里它不被保全。② 同一次探测发现，重启同时丢了守护进程时 Attempt 走的是内核 `abandoned`（进程未被证实退出），既不按"被打断"退款、也不保全——与第 2、3 条对宿主重启的本意有出入，是否另行处理另议（DEFERRED 2026-11-11 条目）。"收尾机会"是否真的存在仍由 M3-06-3 的 brief 核实。恢复侧的落地随 M3-06-2b-2。

**修订（2026-11-11，讨论稿 `claude/interrupted-continuation-discussion-v1.md` §8–§9.3；Henry："可以，我同意这么决定"、"V1我会暂时先用codex做worker"）**：① 第 1 条的"原会话续上"改为**原地续**：新的一次 Attempt 接管上一次的工作树并恢复原会话，条件是进程退出有硬证据（退出标记，或宿主亲眼看到退出）、工作树此刻仍等于快照；快照留作证据与退路；动手前先做宿主探测（在上一次的工作树上换分支、起第二个 dispatch、恢复会话）。② 其余情况照已合入的做法——新工作树、新会话、从快照接着做：上一次被停止或自己失败、快照不可用、合同变了、恢复被拒，或者进程退出只有内核"终端不在了"这一条结论。③ **重启时连守护进程也没了**：认内核的 `terminal_missing` 结论，归为外因打断（不计入 `maxAttempts`、走等待阶梯）并保全，然后按 ②；原地续留到以后有硬证据（例如整机确实重启过）再开；单列小任务 M3-06-2b-3。④ **恢复被拒**不占"连续三次"、不等待，立刻下一次用新会话。⑤ 第 2 条"会话已经很长"的数值门槛去掉，交给 harness 自己的上下文压缩；那一行改读作"修订、修复类的续作一律新会话"。⑥ V1 的 Worker 先用 Codex：**M3-06-2c 只做 Codex 的原地续**，Claude 的原会话续上挪到 V1.5（DEF-50）。不变的：确定性的规则表与逐次审计、合同没变才续、快照的范围与密钥门、先停稳再保全再结算、版本证据。

**修订（2026-11-12，Henry 在 M3-06-3 合入后的两次选择：停滞档位"全局默认 + 每个 Mission 的覆盖"、升档门槛"20 条、90%"、token 预算"整个 Task、只算新 token"；token 部分依据 `claude/token-budget-research-v1.md`）**：① **停滞规则的档位 = 全局默认 + 每个 Mission 的覆盖**（第 9 条 (a)）：Mission 有覆盖时用覆盖，否则用全局默认。② **升档门槛**（第 9 条 (b)）：至少 **20** 条结果已知的观察、其中至少 **90%** 是真停滞（后来仍超时或失败，没有通过验证）时，系统提议把全局默认升一档；人批准才升（DEF-35）。③ **token 预算**（第 10 条，M3-06-3-3）：`maxTokens` 是整个 Task（跨所有 Attempt）的上限，`policy.budget.maxTokens` 是整个 Mission 的总量、在调度准入时执行（同 `maxWallClockMinutes`）；单位只算新 token——未命中缓存的输入 + 缓存写入 + 输出（Codex：`input − cached_input + output`）；每次 Attempt 只记增量（Codex 读 rollout 的 `token_count.last_token_usage`、按事件去重——`exec --json` 的 `turn.completed.usage` 是整个会话的累计；Claude 读每条 assistant 消息的 usage、按消息 id 去重取最大）；到达 Task 上限：停、保全，Attempt FAILED `budget_exhausted`（计入），Task 进 `BLOCKED(budget)` 直到人用 `task.adjust` 提高上限；每次启动的提示里写明剩余预算。由此 Codex 也能中途拦住，第 10 条"Codex 只能事后记账、由运行时长兜底"作废；rollout 的写入时机由 M3-06-3-3 的 brief 在 stub 与真实 rollout 上核实。**验证者的细则（随 M3-06-3-2 brief）**：档位为 `observe`（只记"本来会怎样"）、`notify`（一条待处理项，不动状态）、`stop`（与 `timeout` 同一条停止路径，原因 `stalled`，计入 `maxAttempts`，后继从快照接着做）；全局默认起始为 `observe`（第 9 条 (a)：系统猜的阈值先观察）；两者都只能由人在 Axiom 应用里改，每次改动留一条修订；存进 Axiom 自己的新表，不给 `mission_policies` 加列、不改内核 schema 版本——上游 Orca 自上次全量合并后已用掉自己的 v44–v46（与 Axiom 的 v44–v46 同号不同内容），再加 Axiom 的版本号只会让下一次全量合并的改号更大；升档提议与人的回答同样是 Axiom 自己的表与桌面专用方法（Approval 服务在 M4）。**后果**：M3-06-3-2 再拆成 **M3-06-3-2**（档位与 `notify` / `stop`）与 **M3-06-3-2b**（对账、证据表、升档提议与人的回答）；M3-06-3-3 按 ③ 写。

**修订（2026-11-14，Henry："1和2我同意"；验证者同日提议，`claude/daemon-lost-root-cause-v1.md`）**：修订 ③ 的适用不以 Attempt 目录里有没有退出码文件为条件——内核对无头、非 Planner 的 Attempt 判了旧 runtime 的 `terminal_missing`，就按外因打断结算并保全；退出码文件里的整数只作为证据记进 `attempt.failed`（`exitMarker`），不算第 ① 条原地续所要求的进程退出硬证据，守护进程丢失之后的原地续仍按 ③ 不开。退出码为 0、报告完整的情形在 V1 同样按打断处理：不在恢复里收下提交，保全后由下一次 Attempt 接手；直接收下提交留到以后。起因：M3-06-2b-3 的 brief 把 ③ 收窄成"没有可接受的退出码文件才算"，有退出码文件的 Attempt 因此落到普通放弃——不写 `attempt.failed`、不保全、占一次重试（当时在参考文档里记为限制；2026-11-14 在宿主上定向复现）。落在 M3-06-2b-4。

## D89 · 先合上闭环：M3 功能冻结，M4 提前，第一个上手版本 0.1.0 的切线 — ACCEPTED（Henry 2026-11-15："1，2都同意，之前的六件事也批准"；验证者同日提议，`claude/v1-remaining-and-realignment-2026-11-15-v1.md` §3 与 §6 第 1、4、5、6 条）

**背景**：2026-10-26 以来合入 42 次，M3 从最初计划的 11 个任务涨到 50 个，V1 的 12 条成功标准只动了一条。没有任何代码能把 Task 推到 `INTEGRATED`，所以带依赖的 Task 起不来（12 个 Task 的 fixture 只能跑 3 个根 Task）。四个只读子代理加验证者逐条核实的结论：架构 14 项检查没有不变量被破坏，偏的是顺序与范围管理。

**决定**：
1. **M3 功能冻结。** 只放行已备好的 M3-09-4b-2 与 M3-09-4c-1。M3-09-5a 与 M3-10 名下的加固、打磨条目挪到 0.1 之后，按上手的发现排序。M3 的正式出口（出口 e2e、出口 10 的 DEFERRED 核对、出口 Decision）与 M4 并行做，不挡 M4。
2. **M4 提前，按合上闭环的顺序**：M4-0 → M4-1 → M4-2（到这里带依赖的 Mission 能整个跑下去）→ 收尾与完成判定、交付前的一次批准、本地合入、CompletionReport 最小版、界面上的集成状态与批准卡片 → M3-09-4c-2（policy 编辑，带 `integrationGates`）→ 调度兜底巡检 → 版本号（D90）。这就是 **0.1.0**：一个带依赖的 Mission 在用户自己的本地仓库上从目标走到合入，并给出完成报告。M4-1 与 M4-2 的副作用写成可重入的，应用在合入过程中重启不留半截的批次。
3. **0.1 之后的顺序由上手的发现决定**（Henry 排序）：冲突后的修复回路、重启恢复的完整版、PR 交付与状态读回、M5、M3-09-5a、M3-09-6 / M3-09-7、验证可复现、M3-10 的加固清单、Linux 证据、验收运行。哪些留在 V1、哪些挪到 V1.5，到那时凭结果定，现在不删。
4. **0.x 只保证 macOS**；Linux 的 e2e 证据在 1.0 之前补。D67 不变。
5. **允许在开发机上安装 Playwright 对应版本的 headless 浏览器**，消掉 verify-main 里 25 个同一原因失败的测试文件；其余已知失败的文件逐个写明原因，名单进仓库。
6. origin 上随 fork 带来的上游标签暂不处理，发布脚本用到时再定；删除是远程操作，要 Henry 批准。
7. **不放松的**：12 条不变量；验证独立于实现者并绑定不可变候选；确定性 FAIL 不能被推翻；完成必须有证据；交付必须有人批准。0.1 是"窄"，不是"松"。
8. **验证者的细则（Henry 可推翻）**：估计以"合入的任务"为单位并写明拆分余量，每个里程碑给任务数预算，超出三成即停下来报告；计划文件不当日志，`docs/plans/M4.md` 起每个任务的状态至多三行加验证记录的链接；0.1 之前不从外部项目评审往 DEFERRED 与任务行登记新条目；里程碑汇报带三个数（12 条标准的记分、本期合入按主题的分布、登记与关闭的条数）。

**后果**：D86 的 2026-11-14 修订行 ④ 定的节奏由本条取代（见该条修订行）；`docs/plans/M3.md` 加冻结说明，M3-10 行补回"验证可复现"（D86 ① 及其 2026-11-14 修订要求留在 V1，改写该行时漏掉）；新建 `docs/plans/M4.md`；D67 加修订行。

**修订（2026-11-16，Henry："1，安装webkit"；待定事项 `claude/decisions-pending-2026-11-16-v1.md` 第 1 项）**：第 5 条同样适用于 Playwright 对应版本的 WebKit（约 90 MB）。verify-main 里已知失败的 12 个测试文件有 7 个只差它；装上后复跑确认，已知失败的名单随之改短。

**修订（2026-11-28，Henry："31和32都同意，然后你可以开始"，并在随后的确认里选了"同意，写修订行"与"A：我在 GitHub 上合并"；待定事项 `claude/decisions-pending-2026-11-19-v1.md` 第 16 件第 1、2 条，设计 `claude/remote-delivery-design-v1.md`）**：第 2 条的 0.1.0 切线加上远端。没有远端的仓库照旧在本地快进（D92 h）；目标分支在远端有对应分支的仓库，Mission 从远端的最新提交起步、收尾时对齐一次、批准后推集成分支并开 PR、PR 合并后才 `COMPLETED`——这是 D82 ⑥ 与 D92 d、e 原有的设计，这里只是提前。第 3 条里的"PR 交付与状态读回"因此移进 0.1；M4-6b 取最小版（把远端目标分支的新提交合进集成分支并再回归一次，失败则停下），对齐失败后的修复 Task 与回边 `FINALIZING → EXECUTING` 仍在 0.1 之后。远端的合并由人在托管平台上做，Axiom 只读回；应用内的合并按钮 0.1 不做。任务数预算：0.1 这一组含远端估计 34–36 个（当日已合入 25 个），见 `docs/plans/M4.md` §3。验证者的细则（Henry 可推翻）：0.1 不做"不开 PR、直接快进推送目标分支"的交付；托管平台只保证 GitHub，其余照常走但标为未验证；推上去的提交署名不动；真账号冒烟在发 REMOTE-2 之前另请 Henry 同意。

**修订（2026-11-30，Henry："同意，44我们就按照建议的，可以复用orca的"；待定事项 `claude/decisions-pending-2026-11-30-v1.md` 第 44 件）**：2026-11-28 修订行里“托管平台只保证 GitHub，其余照常走但标为未验证”落成规则：开 PR 或 MR 复用内核的五个适配（GitHub、GitLab、Bitbucket、Azure DevOps、Gitea），一台主机只在它的地址或用户自己配置的登录认得它时才用——github.com、gitlab.com、bitbucket.org 与 Azure DevOps 云端按地址；自建 GitLab 在 `glab` 登录了那台主机时，GitHub Enterprise Server 在 `gh` 登录了它时；Gitea 只在 `origin` 的主机就是 `ORCA_GITEA_API_BASE_URL` 所配的那台时（比内核多一个条件：内核的 Gitea 适配会认领所有别家不认识的主机，并把令牌发过去）；其余的由人在托管平台上手动开。0.1 只把 github.com 上的 GitHub 记为已验证，其余走同一条路，在审计与待处理项里记为未验证；Azure DevOps 与 Gitea 的登录仍是环境变量。随 REMOTE-2b 实现。验证者的细则（Henry 可推翻）：对应分支不在名为 `origin` 的远端上时不自动开（内核只从 `origin` 认仓库）；自建的 Azure DevOps Server 与没有人登录的主机手动开；发出任何请求之前先查登录，没有登录就什么都不发；任何测试都不接真实平台，上一条修订行说的真账号冒烟改在第一次上手之前做，仍然另请 Henry 同意。

## D90 · 软件版本用语义化版本，从 0.1.0 起；V1、V1.5、V2、V3 只是路线阶段的名字 — ACCEPTED（Henry 2026-11-15 提出："v1，v1.5，v2，v3应该是我们计划的版本，而不是软件项目的版本号"；同日批准做法："之前的六件事也批准"；`claude/v1-remaining-and-realignment-2026-11-15-v1.md` §4）

**背景**：`package.json` 的 `version` 仍是上游带来的 `1.4.214`，D40 留着开口项"首个 Axiom 发布版本需 Decision"。这个数既不是 Axiom 的版本，也不是准确的内核版本。0.1.0 小于 1.4.214，会让三处运行时判断反过来（远程与 WSL 主机的降级拒绝 `orcad-host-version-admission.ts`、SQLite 档案的版本下限 `profile-state-build-compatibility.ts`、插件的 `engines.orca`），发布与 dev 通道脚本会被仓库里最高的 `v*` 标签拉回 1.4.x，上游合并脚本对两边都改过的键取上游的值。

**决定**：
1. 软件版本用语义化版本。**0.1.0** = 闭环第一次走通（D89 第 2 条）；0.x 按上手的发现迭代；**1.0.0** = V1 的验收标准全部通过。V1、V1.5、V2、V3 是路线阶段的名字，到达时对应 1.0、1.5、2.0、3.0。
2. `package.json` 的 `version` 就是 Axiom 的版本；另记一个 **Orca 基线**（版本与提交），给需要内核版本的地方用；关于页与 `axiom --version` 显示"0.1.0（Orca 基线 …）"。不采用"`version` 留作内核版本、另加一个 Axiom 版本字段"的做法：安装包、更新器、发布脚本认的都是 `package.json`。
3. 三个小任务，在出 0.1.0 之前、与 M4 并行：① 运行时三处判断，加测试；② `package.json` 与发布、dev 通道脚本（`package.json` 由验证者在宿主上改）；③ 上游合并规则（`version` 取我们的，Orca 基线跟上游）、版本显示，并把写着"V1 supports only…"的用户与模型可见文字改掉（`plan-proposal.ts`、`policy-readiness.ts`、`planner-render.ts`）。
4. 标签用 `v0.1.0`，只推这一个引用。

**后果**：D40 的开口项"首个 Axiom 发布版本"关闭，`CFBundleShortVersionString` 随 `version`；DEF-3 的其余项（`package.json.name`、helper 可执行文件名、NSIS 文案、窗口标题、默认目录）不变，仍在首个发布之前处理；GLOSSARY 随第 ③ 个任务加"路线阶段、软件版本、Orca 基线"三个词。

## D91 · 知识模块：agent 学到的东西全部留下，按"谁说了算"分四类；六条分散的延后项收成一个模块 — ACCEPTED（Henry 2026-11-15："所有的知识不应该随着项目的结束而被抛弃，那有没有可能会有一个知识库的一个module在"；批准设计与分期："1，2都同意"；`claude/knowledge-module-design-v1.md`，检索方法依据 `claude/sag-review-v1.md`）

**背景**：2026-10-21 的讨论（`claude/memory-rsi-review-v1.md`）登记了 DEF-17，相关的 DEF-5、DEF-10 ②④、DEF-19 ②、DEF-32、DEF-38 分散在 V1.5 到 V3，从未当成一个模块设计。今天记录不会被删，但四样"学到的东西"留不下来：Planner 对仓库的理解（提案里没有字段）、Worker 的发现（报告里没有这一栏）、同一个 Mission 内各 Attempt 的重复摸索、人为某个仓库设过的设置（按 Mission 设）。

**决定**：
1. **四类，按权威分**：**记录**（发生过什么，Control Plane 已在写）；**仓库画像**（代码算出来的结构事实按提交缓存、可重算，人确认的设置是权威）；**见闻**（agent 在提案或报告里提出的带证据的说法，没有权威，标"未证实"）；**规则**（即 DEF-17 的 Lesson，人确认，低于 Decision、Task 合同与仓库自己的规则）。agent 说的话本身永远不是权威。
2. **写入只有三条路，都经 Control Plane 校验**：agent 提出见闻（证据锚 = 文件、内容哈希、范围与当时的原文，或检查名与输出哈希；锚对不上的不收，含密钥的拒绝）；人确认设置与规则（只许桌面调用）；整合运行提出规则（DEF-17 的 ConsolidationRun，确定性校验后人批）。
3. **读取四个用处**：给 Planner 与 Worker 的上下文里的可选节（带来源与新鲜度，作为引用的资料，有预算，记入 ContextPackage）；同一仓库跨 Mission 的记录检索；带引用地问一个 Mission（M3-09-6 的后端，引用的编号必须来自实际返回的结果，可离线复核）；CompletionReport 用同一种锚。
4. **存储与检索**：不建第二个状态库；索引从记录派生、可重建；给原件建全文索引，查询时取证，先按范围缩小再排序，基线是 BM25。**不做 L0 / L1 / L2 分层摘要与 Mission 记忆图**（DEF-17 与 DEF-10 ② 的这两部分取消）。见闻的锚在使用前重新核对（在原处、挪了位置、被改过、没了），过期的不进上下文。
5. **Jev 是判断者，只给建议**，经 `DecisionEngine`：证据判断、重复与矛盾、提成规则的四条筛子、规则与 Task 的相关性；每一项都有不用 Jev 的基线。
6. **安全**：见闻与检索到的段落进上下文时一律是引用的资料，带固定声明并转义；知识不碰就绪、权限、必需检查、批准与合入顺序；默认只在本机、只在同一仓库内；用 Jev 要显式打开、自带密钥、走出站名单，内容先脱敏且有上限；每次使用留记录、可对上结果，没用的规则退休。2026-10-21 的八条原则不变。
7. **分期**：**K0 不丢**（随 M4，不加任务：Mission 完成或取消不删记录、证据与对话存档；CompletionReport 的引用用同一种锚）；**K1 记下来**（0.1 之后第一批：报告加"发现"、提案加"对仓库的认识"，校验后保存并在 Task 页与计划卡可见；policy 编辑里"这个仓库以后都这样"）；**K2 找得到**（V1，随 M3-09-6）；**K3 用得上**（V1.5：进上下文、整合运行、知识页、Jev；先在低风险 Task 上开关对照，凭通过率、Attempt 次数与 token 的数据才默认打开）；**K4**（V2 以后：跨仓库、低风险自动采纳、规则提成 skill、定时整合）。

**后果**：DEF-17、DEF-5、DEF-10、DEF-19、DEF-32、DEF-38 各加状态注指向本条；DEF-5 的 CodeGraph 不预设为首选，作为仓库画像里"算出来的部分"的一个可选实现，先做对照。skills（DEF-4）不在本模块。**`DecisionEngine` 的合同今天只容得下同步、确定性的引擎**：接口同步；`AgentFactory.build` 在 `agent_spec` 事务里调用 `engine.rank`；`buildWorkerContracts` 把同一个决定算两遍互相核对；`DecisionRecord.engine` 写死 `'rules'`。随 M5 的可替换性测试改成异步合同：决定在事务外做一次并落成记录，事务里只校验该选择是否仍然合规；记录加引擎标识、请求哈希、实际模型版本、用量与费用（可为空）。

## D92 · M4 的九条设计决定 — ACCEPTED（Henry 2026-11-15："之前的六件事也批准"，其中第 2 件是"M4 的九个决定"按验证者的建议；`claude/m4-design-draft-v1.md` §5，第 i 条按 D89 改）

**决定**：
- a. **批准点**只有交付前一次（D82 ⑥、D79 的 D82 修订）。`AWAITING_APPROVAL` 留在枚举里，V1 不用。ARCHITECTURE、GLOSSARY、AGENTS 里按批次批准的旧文字随 M4-0 改。
- b. **合并树回归** = 该 Task 自己的验收命令，加新的 policy 键 `integrationGates`（默认取已配置的最高一档门）。D82 ⑥ 的"全量回归"读作仓库自己的全套门，不是所有已合入 Task 的命令之和。
- c. **集成分支上的历史**不压缩：`--no-ff` 合并提交，保留候选原有的提交。DEF-22 ⑨ 的"每个 Task 压成一个提交"不做。
- d. **PR 之后分两步**：开 PR 后 Mission 进入"已交付、等合并"，只读地把 CI 与评审状态读回来当证据；PR 合并才 `COMPLETED`；CI 失败、要求修改、冲突或被关闭成为待处理项，由人决定。DEF-34 的自动唤醒修复放在 M4 出口之后。
- e. **目标分支漂移**只在收尾时对齐一次，执行过程中不追。
- f. **预算上调**：人在桌面上调预算这个动作本身就是批准，同一事务里记一条已批准并已使用的 Approval。
- g. **同一仓库同一目标分支**同时只允许一个执行中的 Mission，开始时拒绝第二个（DEF-20 ⑧）。
- h. **没有远程时的本地合入**只在能快进、且目标分支没被任何工作树检出时做，否则停下问人。
- i. **M4 之后的顺序**按 D89 第 3 条，由上手的发现决定；原建议"M3-09-6 → M3-09-7 → M5"不再预设。

**后果**：`docs/plans/M4.md` 按此写任务；DEF-20、DEF-22、DEF-34 各加状态注；M4-0 改掉文档里与 a、d、e 冲突的旧文字。

**修订（2026-11-16，Henry："5. 先留着，6. a"；待定事项 `claude/decisions-pending-2026-11-16-v1.md` 第 5、6 项）**：① Task 合入之后，它各次 Attempt 的工作树与分支在 0.1 先留着，不随合入清掉；清理策略 0.1 之后凭上手的发现再定。② 合并执行器在临时工作树里做 `merge --no-ff` 时带 `merge.verifySignatures=false`——候选是 Control Plane 做的快照提交，没有签名；只作用于这一次合并，不改用户的 git 配置，交付到目标分支时仍按用户自己的设置。这是 M4-1b 合入时验证者定的细则，Henry 确认。

**修订（2026-11-28，Henry："31和32都同意，然后你可以开始"，并在随后的确认里选了"同意，写修订行"与"A：我在 GitHub 上合并"；待定事项 `claude/decisions-pending-2026-11-19-v1.md` 第 16 件第 1、2 条）**：① 补一条 **j**：目标分支在远端有对应分支时（目标分支配置的上游；没配就是 `origin` 上的同名分支；都没有就按没有远端走），Mission 以远端的那一条为准——开始、收尾、交付前各取一次，只取这一条、不取标签；集成分支建在取到的提交上；本地的同名分支不动，只在 PR 合并之后、且没被任何工作树检出时快进。② d 补一句："已交付、等合并"的状态名定为 `AWAITING_MERGE`；远端的合并由人在托管平台上做（Henry 选 A），Axiom 不合并、只读回，应用内的合并按钮 0.1 不做。③ e、h 与 D70 第 2 条不变：执行中不追远端；没有远端的仓库照 h；交付前远端的目标分支不在收尾时的那个提交上就退回重做。

**修订（2026-11-30，Henry："第 37 条：之后"；待定事项 `claude/decisions-pending-2026-11-19-v1.md` 第 37 件）**：d 里“开 PR 后 Mission 进入‘已交付、等合并’”改为：集成分支推到远端之后就进入 `AWAITING_MERGE`，批准单在推送成功的同一个事务里用掉（REMOTE-2a 即按此实现）；开 PR 是同一次交付紧接着的下一步（REMOTE-2b），开成与否都记审计，开不成时 Mission 仍在 `AWAITING_MERGE`，待处理项写明原因。此后再次请求开 PR 时没有一张“已批准、未使用”的批准单：PR 的标题与正文只由批准过的那份完成报告算出，头分支与目标分支由收尾记录定死，而且只能由人在桌面端发起。d 的其余部分不变：只读地读回 CI 与评审状态，PR 合并才 `COMPLETED`，失败、要求修改、冲突或被关闭成为待处理项，由人决定。

## D93 · 结构整理插在 M4-2b 之后；Axiom 的表用自己的 schema 版本号，提前到 M4-5 之前 — ACCEPTED（Henry 2026-11-16："我同意你的建议，并且继续"；验证者同日提议，`claude/architecture-checkpoint-2026-11-16-v1.md`）

**背景**：Henry 问复用性与耦合。验证者在主线 `d1a306bc93` 上做了静态统计：对内核的复用强（Axiom 的主进程产品代码 201 个文件、约 2.2 万行，内核只在 RPC 层与启动入口引用它），大边界干净，12 条不变量没有被破坏；内部有三处在变差。"关掉钩子再写 git"的写法有 5 份，M4-2a-3 与 M4-1c 各再加一份，"git 不许走出自己目录"的保护因此只能逐份添加。16 个较早的模块用 `getAxiomControlPlane()` 取整个 Control Plane，形成一个 25 个文件的导入环。审计事件名是散落的字符串，而 M4-2a-3 与 M4-2b 开始读审计事件来做判断。另有一个共同的根子：Axiom 与上游共用一个 schema 版本号，加列很贵，于是 `verification_runs.batch_id` 用了"开库时补列、不涨版本号"，"集成头应该在哪"从审计事件里读。

**决定**：
1. **M4-2b 合入之后插一个只整理结构、不改行为的任务**（一次做不稳就拆成两个）：(a) 一个公共的 git 写入函数——关钩子、不许走出给定的目录、超时、只回固定的错误码——已有的各处改用它；(b) 脱敏函数从 `context-builder` 搬成独立模块；(c) 被代码读取的审计事件名集中定义，写入方与读取方用同一处；(d) 用 lint 禁止 RPC 层与启动入口之外的新代码使用 `getAxiomControlPlane()`，已有的 16 处以后再迁。
2. **Axiom 的表用自己的 schema 版本号**，不再与上游共用一个计数器，放在 M4-5 之前做。`verification_runs.batch_id` 到时成为 Axiom 自己编号里的一步，`AGENTS.md` 的"持久的 schema 变更要加迁移"不需要开例外。版本号存在哪、已有的步骤怎么对应、与上游下一次同步的关系，写进该任务的 brief，Henry 看过再做。
3. **0.1.0 这一组的任务数估计因此到 20–21 个**，越过 D89 第 8 条"超出三成即停下来报告"的线；Henry 知情并同意。此后每再加一个任务仍然报告。
4. **不变的**：整理不改行为；第 2 条之外不改持久格式；12 条不变量与"独立验证、主机检查、合入后回归"的流程照旧。

**后果**：`docs/plans/M4.md` §3 加两行，任务数预算一段加一句。待定事项（`claude/decisions-pending-2026-11-16-v1.md`）第 8 项已定，第 7 项的 a、b 不再单独定。验证者的细则（Henry 可推翻）：整理放在 M4-2b 之后而不是之前——那时各处的测试都在，改动是机械的，也不耽误打开开关。

**修订（2026-11-16，Henry："需要我定的，按照你的建议来走。1，安装webkit，2. 只承诺 en和zh， 3. 清理，4.权限已经开好，5. 先留着，6. a， 7. a， 8. b，9.b 一张一行的表，10. a"；待定事项 `claude/decisions-pending-2026-11-16-v1.md` 第 7、9、10 项，做法草案 `claude/axiom-schema-version-design-v1.md`）**：① 第 2 条的做法：同一个数据库里一张只有一行的表 `axiom_schema`，记 Axiom 的 schema 版本（`version`）、上游那条编号链在这个库上做到第几步（`upstream_version`，现在是 43，以后由内核那条链的事务来改）、最后一次做登记或升级步骤的应用版本（`app_version`，只为排查）。Axiom 的步骤排在内核那条链之后；第 1 步是基线——Axiom 至今加在已有表上的八个列（v45 的两列、v46 的五列、`batch_id`），先探测再加，盖过章的库打开时只读一行、不再探测；内核的 `SCHEMA_VERSION` 仍是 46，内核那条链不动。把 Axiom 的表搬到另一个文件的做法不采用（触发器与事务不能跨文件）。② 拆成两个任务：**SCHEMA-1** 登记，不改行为；**SCHEMA-2** 打开一个比自己新的 Axiom 写过的库时，Control Plane 不启动并报一句固定的话，终端与编辑器照常——出 0.1.0 之前做。③ 0.1.0 这一组的任务数估计因此到 22–23 个。④ 待定事项第 7 项选 a：M4-2a-1 的"开库时补列、不涨版本号"得到认可；它随 SCHEMA-1 成为基线的一部分，`AGENTS.md` 不开例外。⑤ 第 1 条 (a) 的公共 git 写入函数（STRUCT-1）照"不改行为"没有给原来没有的地方加"不许走出目录"、超时或固定的错误码；STRUCT-1 的报告列出的缺口，0.1 上手之后再定要不要补（待定事项第 10 项选 a）。

## D94 · V1 只承诺 `en` 与 `zh` 两种界面语言；其余五种运行时回落英文，发版前后单独做一次本地化 — ACCEPTED（Henry 2026-11-16："2. 只承诺 en和zh"；待定事项 `claude/decisions-pending-2026-11-16-v1.md` 第 2 项的 a，验证者 2026-11-14 提议）

**背景**：渲染进程有七个语言目录（`en`、`zh`、`es`、`fr`、`ja`、`ko`、`pt`）。到现在每个界面任务都把新键加进全部七个，另外五种多数只是把英文原样填进去——主线 `23435b2d0d` 上英文里带 Mission 字样的 42 条文案，`es`、`fr`、`ja`、`ko` 各有 40 条与英文一字不差。每个界面任务因此多改五个大文件，却没有带来译文。D32 已经接受过"其他五种语言丢失翻译时回退英文"。

**决定**：
1. V1 只承诺 `en` 与 `zh`。新的界面文案只加进这两个目录。
2. 另外五种语言的目录保留，已有的内容不删；缺的键运行时回落到英文。
3. 发版前后单独做一次本地化，把五种语言补齐并校对；那之前不在任务里顺手填。
4. 本地化检查（`verify:localization-*`）不用改（验证者 2026-11-17 读过）：它们只在别的语言出现 `en` 没有的键、占位符对不上、或通用术语被改回英文时失败；别的语言缺键只统计、不失败。`en` 与 `zh` 两边都加了没有，由每个界面任务的 brief 与 sidecar 来管。

**后果**：界面任务的 brief 从 M4-5 起只要求 `en` 与 `zh`。

**修订（2026-11-18，Henry："拒绝文字的中文可以放到之后，这个现在0.1不着急，文字语言我们再想个别的方式"；SCHEMA-2 合入后的说明见待定事项 `claude/decisions-pending-2026-11-16-v1.md`）**：Control Plane 的拒绝文字——主进程里产生的 `reason` 与 `nextSteps`，界面显示成"错误码: 原因"——不在 0.1 的 `en` / `zh` 承诺之内。它们今天都没有译文，绝大多数是机器词（`src/main/axiom` 的产品文件里 144 处是机器词、4 处是英文句子）。0.1 不为它们加译文，M4-5b 也不带"错误码 → 译文"的表；之后用什么方式处理文字语言，由 Henry 另定。决定第 1–3 条照旧适用于渲染进程自己的界面文案。

## D95 · 0.1 的做法：先把自己的核心融入 Orca 基底，用 T3 Code 的代码补强；消化两者放在之后 — ACCEPTED（Henry 2026-11-27 提出："v0.1我们要做的是先把我们自己的核心融入到Orca基底，同时用T3 code让我们的更完善，之后我们才是消化orca和T3 code全部改成我们自己的"；2026-11-28："31和32都同意，然后你可以开始"；待定事项 `claude/decisions-pending-2026-11-19-v1.md` 第 31、32 件）

**背景**：D82 的 2026-11-11 修订行定了复用原则（护城河认真自己做；新建的东西先找现成的；已经跑通的，不为换成更好的而重做），2026-11-21 的复用清单（`docs/reference/reuse-map.md`）把 T3 Code 写成"默认只借设计、规则与测试方法，代码自己写"。2026-11-28 对 0.1 剩余任务的复查（同一份文档第 10 节）：远端这一组里与托管平台打交道的读写，内核都有现成函数；T3 Code 自己的 TypeScript 文件 49% 依赖 Effect，本仓库没有 Effect，能移植的是十来个纯函数文件。

**决定**：
1. **0.1 的做法**：Axiom 自己的核心（Control Plane、Task DAG、验证、集成、交付与批准）建在 Orca 内核上；内核里现成的能力经它已有的服务与函数边界直接调用，不为"改成自己的"而重写。把 Orca 与 T3 Code 的代码消化、改写成自己的，放在 0.1 之后。
2. **T3 Code 的代码可以移植进产品**，限于不依赖 Effect 的纯 TypeScript 小件；绑在 Effect 上的部分仍然只借设计、规则与测试场景。0.1 不引入 Effect。
3. **移植的规矩**：固定到一个提交；移植来的文件在文件头写明出处（仓库、提交、原路径）与原版权行；`NOTICE.md` 有一条 T3 Code 的 MIT 声明；产品里不出现 T3 Code 的名称（出处说明除外）、字标、图标与素材（它的商标政策）。
4. **适配的分工**不变（2026-11-23）：只读子代理先出适配单，验证者核对后写进 brief 的"先看这里"，检查清单里有对应的复用检查；改写由 Worker 做，Worker 不得调用其他模型。

**不改的**：`AGENTS.md` 的内核边界（经已有的服务与 RPC 边界扩展，不另起一套）；D56（从上游取什么）；D89 第 8 条（0.1 之前不从外部项目评审往 DEFERRED 与任务行登记新条目）。

**后果**：`docs/reference/reuse-map.md` 关于 T3 Code 的一句改写，并加入 2026-11-28 的取用清单（第 10 节）；`NOTICE.md` 的 T3 Code 条目随第一个移植 T3 文件的任务的规划提交加入。
