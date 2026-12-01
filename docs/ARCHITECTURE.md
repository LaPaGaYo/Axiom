# Axiom：自主软件工程控制平台 · 整体架构 V1.1

更新日期：2026-11-05（§4.7 依赖方向与端口，D87）；其余 2026-09-26
基于：整体设计 V1（2026-09-26）；代码审计快照 `stablyai/orca@646e9a5`（Orca 1.4.197），**fork 冻结基线 `3eb1adec2`（tag `axiom-base`，D19）**，审计结论已在基线上复核，见 `docs/reference/orca-mapping.md`
仓库落位：`docs/ARCHITECTURE.md`
术语与枚举以 `docs/GLOSSARY.md` 为准；决策编号见 `docs/decisions/DECISION_LOG.md`（D1–D8 已拍板；D6a、D7a 的修正与 D9–D16 已于 2026-10-17 拍板）。

## 1. 产品定义

Axiom 是一个**目标驱动的自主软件工程控制平面**。用户为一个 repository 创建一个 **Mission**，给出目标、约束与验收要求；系统负责：

1. 理解目标与现有代码库；
2. 生成并维护版本化计划（PlanRevision）；
3. 把计划转化为带依赖的 Task DAG；
4. 为每个 Task 动态生成 AgentSpec 与 ContextPackage；
5. 调度 Claude Code、Codex、Antigravity（原 Gemini CLI）、OpenCode 等执行者；
6. 管理隔离的 worktree、终端、会话与上下文；
7. 独立验证每一次提交；
8. 串行集成通过验证的候选；
9. 在失败、阻塞或目标变化时重新规划；
10. 在高风险节点请求人工决策或批准；
11. 以可恢复、可审计的方式推进 Mission 直至有证据的完成。

一句话定位：

> 把软件工程目标转化为持久化计划与任务图，动态组织专业 AI Agent，并通过独立验证、受控集成和人工治理完成交付。

## 2. 我们解决的不是「多开几个 Agent」

Orca 已经解决了昂贵的执行问题：终端、PTY、Git worktree、Agent CLI、SSH、WSL、远端运行时、进程状态、浏览器与桌面工作台，以及一套 orchestration 原语（Run、Task、Dispatch、worker、message、decision gate、federation）。

但 Orca 的编排语义是「Worker 说完成就完成」：`worker_done` 在同一事务把 Task 置 `completed` 并解锁下游任务；自动 coordinator 已退役，现在的 coordinator 是终端里跟 skill guide 的 LLM。Axiom 的差异正在于**项目级闭环**：

```text
Goal
  → Repository Understanding
  → Versioned Plan
  → Task DAG
  → Agent Organization
  → Execution
  → Independent Verification
  → Controlled Integration
  → Replanning
  → Evidence-backed Completion
```

因此产品不是：多 Agent 聊天室；Coding Agent launcher；依赖一个永不退出的 Master Agent；让 Worker 自己宣布完成的脚本；把全部上下文塞进同一个 conversation。

## 3. 最高层设计原则

12 条不可协商的不变量在 `docs/PROJECT_CONSTITUTION.md`。本节只解释它们在架构上的含义。

### 3.1 LLM proposes; the Control Plane decides and persists
LLM 负责开放式推理和提出方案；确定性 Control Plane 负责校验、授权、持久化和状态转换。LLM 不直接改权威状态、绕过依赖、宣布验证通过、合并分支、扩大权限或预算、创建子 Agent。

### 3.2 Task lifetime > Agent lifetime
Task 是长期存在的工作对象；Agent 只是某次 Attempt 的临时执行者。Attempt 可以崩溃、重试、换 provider，Task 的身份、依赖、验收标准与历史不变。

### 3.3 Worker completion ≠ verified completion
Worker 的 `SUBMISSION` 只能把 Task 推进到 `SUBMITTED`。`VERIFIED`、`INTEGRATION_READY`、`INTEGRATED` 只能由 VerificationService 与 IntegrationController 产生。

### 3.4 一个 Task 只有一个权威 stage
项目级权威是 `task_stages.stage`（D2）。Orca `tasks.status` 是 Attempt 执行投影，其 `completed` 的含义是「当前 Attempt 已结算」，不是「任务完成」。Task DAG 只存于 `mission_task_edges`，不使用 Orca `tasks.deps`（D10）。

### 3.5 Typed messages，而不是无限聊天
八种消息类型（`INFORM / REQUEST / QUESTION / DECISION / BLOCKED / HANDOFF / REQUEST_SUBTASK / SUBMISSION`），摘要在消息里、正文在 Artifact 里，按对象关系与订阅路由，不广播。

### 3.6 单一权威写入路径
UI、CLI、Mission Intelligence、Worker 都通过 `axiom.*` Runtime RPC 进入 Control Plane。任何模块不得绕过 service 层写编排数据库；renderer 不启动 shell。

### 3.7 风险分级升级
低风险、高置信度选择走规则或 DecisionEngine；复杂判断交给 specialist LLM（advisory）；架构变化、权限提升、发布与不可逆操作交给人类（Approval）。

### 3.8 Control Plane 可重启
所有调度、队列与等待都从数据库派生；没有内存态调度器，也没有必须长驻的 LLM 会话。

## 4. 整体架构

```mermaid
flowchart TD
  UX["Mission Experience Layer\nMission Home · Plan & DAG · Evidence · Approvals"]
  INTEL["Mission Intelligence\nPlanner · Architect · Reviewer · Replanner"]
  DEC["DecisionEngine\nRulesEngine · optional Jev · LLM fallback"]
  CTRL["Control Plane\nMissionController · Scheduler · AgentFactory · ContextBuilder\nMessageRouter · VerificationService · IntegrationController\nApprovalGateway · RecoveryService · AuditLog"]
  EXEC["Orca-derived Execution Kernel\nRPC · worktree · PTY · Git · remote"]
  WORKERS["Workers\nClaude Code · Codex · Antigravity（原 Gemini CLI） · OpenCode"]

  UX -->|axiom.* RPC| CTRL
  CTRL -->|schema-bound prompts| INTEL
  INTEL -->|schema-valid proposals| CTRL
  CTRL --> DEC
  DEC -->|advisory| CTRL
  CTRL -->|workerStart / worktree / send| EXEC
  EXEC --> WORKERS
  WORKERS -->|axiom attempt * (host-verified caller)| CTRL
  EXEC -->|liveness · run mailbox| CTRL
  CTRL --> UX
```

### 4.1 Mission Experience Layer
面向人的界面与操作入口：创建 Mission、输入目标与约束；审阅计划；查看 DAG、进度、风险、证据；处理 Question 与 Approval；必要时进入终端、编辑器、diff 工作台。UI 不是状态权威，只是 Control Plane 的投影；每个乐观更新都必须与 Control Plane 对账。

### 4.2 Mission Intelligence
由 frontier reasoning model 承担不适合硬编码的开放式工作：需求理解、代码库分析、架构设计、计划与里程碑生成、Task DAG proposal、验收标准 proposal、失败根因分析、大范围 replanning、语义 review、完成度语义审查。四个角色：**Planner、Architect、Reviewer、Replanner**。

运行方式：通过与 Worker 相同的 provider 适配层启动（优先 Claude/Codex 的结构化会话适配器），在只读 worktree 中工作，输出必须是 schema-valid proposal，经 `axiom.plan.propose` / `axiom.decision.propose` 等命令进入 Control Plane。V1 不引入独立的 API key 管理——复用用户已有的 provider 配置。

### 4.3 DecisionEngine
为封闭候选集合提供快速选择、评分、分类和排序：

```ts
interface DecisionEngine {
  choose(input: ChoiceRequest): Promise<ChoiceResult>
  score(input: ScoreRequest): Promise<ScoreResult>
  classify(input: ClassifyRequest): Promise<ClassifyResult>
  rank(input: RankRequest): Promise<RankResult>
}
```

实现：RulesEngine（基线，必备）、Jev（可选 typed decision model；V1 只作 Attempt Supervisor 的建议性分类，BYOK，D60；学习型用法在 V2）、小型 classifier、frontier-LLM fallback。适用：provider 路由、context 候选排序、事件路由、replan 分级、风险分级。输出是 advisory，除非确定性 policy 明确授权在给定置信度与风险等级下自动执行。它不能替代依赖检查、权限判断、测试结果和审批规则。

### 4.4 Control Plane
系统的权威核心，主要是确定性代码，不是超级 Agent。服务与职责见术语表 §2；本文 §6–§15 逐一展开。落位 `src/main/axiom/`（D12），只通过 RPC 方法注册与 service 边界接入 runtime。

### 4.5 Orca-derived Execution Kernel
复用：`OrcaRuntimeService` 与 Runtime RPC；PTY、daemon、terminal persistence；Git 与 worktree；provider adapters 与 agent hooks；SSH、WSL、relay、远端运行时（V1 之后启用）；agent status；文件、diff、browser/computer 能力；orchestration 的 Run（仅作容器与 `run:<runId>` mailbox）、dispatch/worker 生命周期、messages/deliveries/唤醒、宿主核实的调用方身份（D73）、decision gate（仅 Task 级 QUESTION）、federation。

**不复用**：已退役的自动 Coordinator 循环与 `coordinator_runs`；`promoteReadyTasks` 作为依赖权威；decision gate 作为 Approval。

Execution Kernel 只回答「在哪里、以什么进程和工作区执行」，不决定 Mission 应该做什么。

**长期方向（D55）**：内核按子系统逐步换成 Axiom 自有实现（预期顺序见 D55，路线图与上游同步截止点见 DEF-7）；每次替换一条 Decision，原位替换、任何时刻只有一个权威实现；被替换前本节的复用清单照常有效。

### 4.6 Worker Plane
Claude Code、Codex、Antigravity（原 Gemini CLI）、OpenCode 等是可替换的临时执行者。Worker 接收 ContextPackage，在授权 worktree 内执行，通过 `axiom attempt <verb>` 发出类型化消息与 SUBMISSION；heartbeat 由执行内核维持，不是产品消息。

### 4.7 依赖方向与端口（D87，2026-11-05）

Control Plane 的代码结构是以权威核为主干的端口—适配器结构，从内到外四圈，依赖只能向内：

| 圈 | 内容 | 落位 | 允许依赖 |
|---|---|---|---|
| 0 合同 | zod schema、id、错误码、stage 词汇、mutations 清单、effect 种类、harness 能力旗、证据导出格式 | `src/shared/axiom-contract/` | 无 |
| 1 权威核 | MissionController、Scheduler / admission、VerificationService、IntegrationController、MessageRouter、ContextBuilder、RecoveryService、caller authority、policy、stores、DecisionEngine 接口与 RulesEngine 基线 | `src/main/axiom/` | 圈 0 + 自己声明的端口 |
| 2 端口 | 核拥有的接口与契约测试：`DispatchHost`、`WorkspaceHost`、`MessageTransport`、`HarnessAdapter`、`VerificationRunner`、`SourceControlHost`、`DecisionEngine`、`CodeIntelligence`、`EvidenceExporter` | 接口在核内；契约测试 `src/main/axiom/kernel-contract/` | 圈 0 |
| 3 适配器 | Orca 内核适配（dispatch、worktree、mailbox、orchestration SQLite）、RPC（`src/main/runtime/rpc/methods/axiom/`）、CLI、renderer、MCP 服务器、Jev、CodeGraph、源码托管、导出器 | 各自目录 | 圈 0–2 |
| 4 宿主 | Orca 的 PTY / daemon / git / SSH / relay / 账号（§4.5） | `src/main/runtime` 等 | — |

两条规则：**向内**——外圈可以 import 内圈，内圈不能 import 外圈（内核不 import Axiom；核不 import renderer / CLI；`src/main/runtime` 只在 `rpc/methods/axiom/` 接入）；**出口唯一**——核只通过持久化副作用 outbox 产生副作用（命令事务 = 审计 + 投影 + 收据 + outbox 一起提交，执行器在提交后取租约），只通过端口读外界。harness 适配器以能力旗声明它提供什么，核按旗与降级策略决定路由；没有证据的旗按不存在处理。边界由 `pnpm lint` 的规则与契约测试守住：现有核对内核的直接 import（接缝清单 `.axiom-work/upstream-3-seams.tsv`）是白名单的初稿，只收不放。端口只在 D55 路线图点名替换或第二个实现出现时抽，不预先抽象；不做插件系统或通用事件总线。分期与细节见 DEF-48 与 `claude/def-48-architecture-v1.md`。

## 5. 核心领域对象

完整定义、权威归属与 Orca 基础见术语表 §3 与 `docs/reference/orca-mapping.md` §2。这里只给对象关系图：

```text
Mission ──1:1── Orca Run（容器 / mailbox）
  ├── GoalRevision*（一个 ACTIVE）
  ├── PlanRevision*（一个 APPROVED；含 Milestone 分组）
  │     ├── Task*（tasks + task_stages）
  │     └── TaskEdge*（mission_task_edges）
  ├── Task
  │     ├── Attempt*（≡ Orca dispatch）── AgentSpec、ContextPackage
  │     │     └── Submission（不可变）── Candidate（commit/tree）── Artifact*
  │     └── VerificationRun*（按 Candidate）
  ├── IntegrationBatch*（V1 每批一个 Candidate）
  ├── Decision*、Approval*、Question*、Message*
  ├── Policy（Mission 级）
  ├── AuditEvent*（只追加）
  └── CompletionReport（Artifact）
```

与 V1 相比的实质变化：顶层对象 Project → Mission（D1）；新增 GoalRevision、TaskEdge、Submission、Candidate、Policy 为显式对象；Milestone 降为 PlanRevision 内的分组标签；Attempt 不新建表（`attemptId ≡ dispatchId`）。

## 6. 权威状态机

枚举值以术语表 §4 为准；本节给出转换条件与副作用。

### 6.1 Mission

```text
DRAFT → ANALYZING → PLAN_REVIEW → PLANNED → EXECUTING → FINALIZING → READY_FOR_APPROVAL → COMPLETED
EXECUTING ↔ REPLANNING
任一非终态 → PAUSED（可恢复到前一状态）/ BLOCKED / FAILED / CANCELED
```

| 转换 | 条件 / 副作用 |
|---|---|
| `DRAFT → ANALYZING` | Mission 已绑定 repository 与目标分支，GoalRevision ACTIVE；启动 Planner |
| `ANALYZING → PLAN_REVIEW` | `axiom.plan.propose` 写入 PROPOSED PlanRevision |
| `PLAN_REVIEW → PLANNED` | PlanRevision APPROVED（人工或 policy 自动）；物化 Task、TaskEdge、`task_stages=DEFINED` |
| `PLAN_REVIEW → ANALYZING` | PlanRevision REJECTED（`axiom.plan.reject`，记录理由）；等待新的提案 |
| `PLANNED → EXECUTING` | 用户启动或 policy 自动启动；Scheduler 开始 admission |
| `EXECUTING → REPLANNING` | `MAJOR_REPLAN`（V1 只由人发起：改 Goal 或从待处理项选"重新规划"，D8 修订；自动分级在 V2）；暂停新 admission，活跃 Attempt 按 policy 继续或停止 |
| `REPLANNING → EXECUTING` | 新 PlanRevision APPROVED，旧 revision SUPERSEDED，Task 继承/取消/重绑完成 |
| `EXECUTING → FINALIZING` | 所有 required Task ∈ {`INTEGRATED`, `CANCELED`}，无活跃 Attempt（M4-6a：由 Scheduler 的每一轮最先判定，只看 Task 的 stage——每个 Task 都是 `INTEGRATED` 或 `CANCELED`，且至少一个 `INTEGRATED`；Attempt 的状态是读时算出来的投影、不存库，不参与判定（验证者的细则，Henry 可推翻）；同一事务入队 `mission.finalize`） |
| `FINALIZING → READY_FOR_APPROVAL` | 目标分支漂移已合入集成基线并通过最终全量回归；completion gate 全部通过；CompletionReport 生成（M4-6a 是最小版：`mission.finalize` 核对集成头就是库里记的那个，只读地确认集成分支包含目标分支的最新提交——不包含就停在 `FINALIZING`、原因 `target_branch_moved`，对齐是 M4-6b；这时最后一个批次的合并树回归就是最终回归；门禁逐项连同证据记进审计 `mission.finalization`（M4-6a 七项，M4-10 起八项）。M4-10：全部通过时执行器把 CompletionReport 存成一份产物（种类 `completion_report`，JSON，格式版本 1，只由数据库与这次读到的两个提交得出），收尾记录写明它的编号与哈希；记下 `ready` 的事务先重建报告并比对哈希，相同才写记录并进入 `READY_FOR_APPROVAL`，不同则什么都不写、由 outbox 重试） |
| `READY_FOR_APPROVAL → COMPLETED` | 交付 Approval GRANTED（V1 总是要求，D92 a）；Delivery 成功：没有远程时本地快进合入目标分支（D92 h）；有远程时开 PR，PR 合并之后才 COMPLETED（D92 d；开 PR 到合并之间的状态名在做 PR 交付时定） |
| `FINALIZING → EXECUTING` | 目标分支漂移合并冲突或最终全量回归失败：没有肇事候选，Control Plane 建 FIX_TASK（D79），审计 `mission.finalizing_reopened{reason}`；required Task 再次全部 INTEGRATED 后重新进入 FINALIZING（D70） |
| `READY_FOR_APPROVAL → FINALIZING` | 交付前目标分支 HEAD 不等于 FINALIZING 时合入的 HEAD；交付 Approval 随之失效（D70） |
| `* → BLOCKED` | Mission 级阻塞：未解决的 blocking Question / Decision / Approval，或预算耗尽；交付 Approval DENIED → `BLOCKED(delivery_denied)`（D70） |
| `BLOCKED → <进入前的状态>` | 阻塞原因解除；目标状态 = `missions.previous_status`，由 MissionController 校验 |
| `* → FAILED` | 无安全有界恢复路径且用户放弃；须记录原因 |

集成在 `EXECUTING` 期间持续发生（每个 VERIFIED 候选由验证结论触发的那一轮调度请求入队，M4-2b），`FINALIZING` 只是最终回归与完成门评估。

`PAUSED`（D70）：停止新 admission 与新 VerificationRun 领取；运行中的 Attempt 按 policy `pauseMode: drain | stop`（默认 drain）；集成不开新批次；wall-clock 预算与 Approval 过期停表；恢复回 `previous_status`。

### 6.2 GoalRevision 与 PlanRevision

```text
GoalRevision: PROPOSED → ACTIVE → SUPERSEDED
PlanRevision: PROPOSED → APPROVED → SUPERSEDED ; PROPOSED → REJECTED
```

- 用户直接编写的 Goal 创建即 ACTIVE；Planner 提出的 Goal 修正为 PROPOSED，用户接受后 ACTIVE。Goal 变更 = `MAJOR_REPLAN` 触发。
- 任一时刻只有一个 APPROVED PlanRevision。新 revision 批准时，对旧 Task 逐个记录处理方式：`inherit`（同一 Task 继续，stage 不变）、`cancel`（CANCELED，附授权理由）、`rebind`（同一 Task 改属新 revision 并更新 spec/edges；若已 INTEGRATED 则只能 inherit）。
- 旧 revision 与其 Task 集永不删除；CompletionReport 需要它们解释「计划如何变化」。

### 6.3 Task stage（权威）

```text
DEFINED → READY → RUNNING → SUBMITTED → VERIFYING → VERIFIED → INTEGRATION_READY → INTEGRATED
RUNNING   → NEEDS_FIX（Attempt 失败/放弃/超时且重试预算未耗尽）
VERIFYING → NEEDS_FIX（FAIL）
NEEDS_FIX → READY（新 Attempt）
任一非终态 → BLOCKED / CANCELED
```

| 转换 | 条件 |
|---|---|
| `DEFINED → READY` | 上游依赖全部 `INTEGRATED`（V1 只支持这一阈值，D69 修订）∧ PlanRevision APPROVED ∧ Mission EXECUTING ∧ 无阻塞 Question/Approval ∧ Task 与 Mission 预算未耗尽 |
| `READY → RUNNING` | Scheduler admission 通过，Attempt 启动成功（Orca `dispatched`） |
| `RUNNING → SUBMITTED` | `axiom.attempt.submit` 校验通过，Candidate 快照生成（D4） |
| `SUBMITTED → VERIFYING` | VerificationRun 由 QUEUED 进入 RUNNING |
| `VERIFYING → VERIFIED` | verdict PASS |
| `VERIFYING → NEEDS_FIX` | verdict FAIL；失败证据进入下一 Attempt 的 ContextPackage |
| `VERIFYING → BLOCKED` | INCONCLUSIVE 升级到 HUMAN_REVIEW 且等待中 |
| `VERIFIED → INTEGRATION_READY` | 有生效候选、它最近一次（不属于批次的）验证是 PASS、全部上游依赖 INTEGRATED；由 Scheduler 的一轮在重算就绪之后写入，同一事务入队 `integration.apply`（M4-2b；高风险 Approval 在批次 PROMOTABLE 之后，D79） |
| `INTEGRATION_READY → INTEGRATED` | 所属 IntegrationBatch PROMOTED |
| `INTEGRATION_READY → NEEDS_FIX` | 批次 CONFLICT 或 FAILED（D79）；候选 SUPERSEDED；修复 Attempt 的基线为 `integration_merge` |
| `RUNNING → NEEDS_FIX / BLOCKED` | Attempt FAILED/STOPPED/ABANDONED：重试预算未耗尽 → NEEDS_FIX；耗尽 → BLOCKED，待处理项给人三个选项：经 Approval 加预算、取消、重新规划（D70 修订、D8 修订） |
| `BLOCKED → <stage>` | 按原因解除（D70 修订）：Question 答复且 Attempt 仍活着 → RUNNING；`approval_denied` → NEEDS_FIX 或 CANCELED；`retry_budget_exhausted` → 经 Approval 加预算后 READY，或 CANCELED；其余 → READY，不回 RUNNING |
| `* → CANCELED` | 授权取消（PlanRevision 变更或用户）；活跃 Attempt 先 stop/abandon |

Orca `tasks.status` 与 stage 的并存关系见 `orca-mapping.md` §3a；UI 投影文案见 §15。

### 6.4 Attempt（投影）

Attempt 不新建状态表，由 Orca `dispatch_contexts` × `worker_dispatches` × liveness 投影（术语表 §4.6）。要点：

- 启动：`STARTING → RUNNING`；启动结果未知为 `START_UNKNOWN`，Task 保持 RUNNING，RecoveryService 负责收敛。
- 结束：`SUBMITTED`（成功结算）或 `FAILED / STOPPED / ABANDONED`；`STOP_UNKNOWN` 同样由 RecoveryService 收敛。
- `liveness = unverifiable` 期间 Attempt 视为仍在 RUNNING：**禁止对同一 worktree 冷启动新 Attempt**；超过 policy 时限（默认 30 分钟，可配）→ `ABANDONED` 并留证据。只有执行宿主给出 `exited` 才允许结算为 FAILED/STOPPED。
- 重试是新的 dispatch，`retry_of_dispatch_id` 指向前一 Attempt；前一 Attempt 的记录永不删除。
- 结算后 worktree `retained`，只读保留到候选 SUPERSEDED 或 INTEGRATED。

### 6.5 Candidate、Submission

- Submission 不可变；一个 Attempt 至多一个 Submission（`submissions.dispatch_id UNIQUE`）。被拒绝的提交（stale、duplicate、mismatched、unauthorized）只写 AuditEvent，不改任何状态。
- Candidate：`ACTIVE → SUPERSEDED`。同一 Task 任一时刻至多一个 ACTIVE Candidate；新 Submission 使前一候选 SUPERSEDED，并 CANCELED 其未完成的 VerificationRun。合入时冲突的候选也 SUPERSEDED，这时没有继任者（§12.2）。

### 6.6 VerificationRun

```text
QUEUED → RUNNING → PASS | FAIL | INCONCLUSIVE
INCONCLUSIVE → HUMAN_REVIEW → PASS | FAIL（V1；SPECIALIST_REVIEW 保留给 DEF-40）
任一非终态 → CANCELED（候选 SUPERSEDED）
```

Review（V1 只有人，D82）只能收敛 `INCONCLUSIVE`，**不能**推翻 deterministic `FAIL`。

属于批次的 run（合并树回归，§12.2 第 3 步）不进 `HUMAN_REVIEW`：`INCONCLUSIVE` 就是它的终点，由合并执行器重试；重试、中断或批次作废时，还没结束的 run → `CANCELED`。

### 6.7 IntegrationBatch

```text
QUEUED → APPLYING → TESTING → PROMOTABLE → PROMOTED
APPLYING → CONFLICT               （原 Task → NEEDS_FIX，候选 SUPERSEDED，D79）
TESTING  → FAILED                 （原 Task → NEEDS_FIX，候选 SUPERSEDED，D79）
PROMOTABLE → AWAITING_APPROVAL → PROMOTED | REJECTED
任一非终态 → SUPERSEDED
```

`PROMOTED` = 集成基线 ref `axiom/integration/<missionId>` 前进到本批次的合并 commit。只有合并执行器动这个 ref（M4-2a-3）：新批次开始前核对它正是库里记的那个 commit——最近一次 `integration.batch_promoted` 的合并 commit，还没晋升过则是 Mission 启动时记下的基线——不是就不开始（`integration_head_unexpected`）；回归通过后确认它不是符号引用、没有工作树检出它，再以"旧值必须等于批次的 base"的方式前进，不运行仓库 hooks。ref 已经在某个批次的合并 commit 上而库里还是 `PROMOTABLE` 时以 ref 为准，补记 `PROMOTED`；这样的批次不会被作废。

V1 的合入自动进行，批次上不等批准，唯一的 Approval 在交付前（D92 a）；`AWAITING_APPROVAL` 与 `REJECTED` 留在枚举里，V1 不用。批次级失败回原 Task 修复；FIX_TASK 只用于没有肇事候选的 Mission 级失败（§12.3）。合并没法尝试、或合并树回归没有结论（环境问题）时有界重试，仍不行则批次 `SUPERSEDED`、Task `BLOCKED`（原因 `integration_unavailable`，不计入重试、不送修）；Mission 级的待处理项（M4-4）建成后取代这一做法。

### 6.8 Approval、Decision、Question

- Approval：`PENDING → GRANTED | DENIED | EXPIRED | REVOKED`；`GRANTED → CONSUMED`（单次使用）。
- Decision：`PROPOSED → ACCEPTED | REJECTED`；`ACCEPTED → SUPERSEDED`。
- Question：`OPEN → ANSWERED | WITHDRAWN`。

## 7. 端到端执行流程

```mermaid
flowchart TD
  A["用户创建 Mission：repository · 目标分支 · Goal · Policy"] --> B["Planner 分析代码库与约束（只读 worktree）"]
  B --> C["axiom.plan.propose：schema-valid PlanRevision"]
  C --> D["Control Plane 校验 DAG、验收标准、风险；Mission → PLAN_REVIEW"]
  D --> E["人工 / policy 批准；物化 Task、TaskEdge、task_stages=DEFINED"]
  E --> F["MissionController 计算 readiness；Scheduler admission"]
  F --> G["AgentFactory → AgentSpec；ContextBuilder → ContextPackage"]
  G --> H["attempt-launcher：worktree axiom/attempt/<taskId>/<seq> + workerStart（system principal）"]
  H --> I["Worker 执行；axiom attempt inform/ask/blocked/handoff/request-subtask"]
  I --> J["axiom attempt submit → Candidate 快照 → Submission → Orca 结算 → SUBMITTED"]
  J --> K["VerificationService：验证 worktree @ candidate；deterministic → acceptance → diff/Artifact；INCONCLUSIVE 交人"]
  K -->|FAIL| L["NEEDS_FIX：新 Attempt 携带失败证据"]
  L --> F
  K -->|PASS| M["VERIFIED → 依赖满足 → INTEGRATION_READY → Integration Queue"]
  M --> N["IntegrationController：临时分支合并 → 集成树全量回归"]
  N -->|CONFLICT| L
  N -->|TESTING FAILED| L
  N -->|PASS| P["PROMOTABLE → PROMOTED；Task INTEGRATED"]
  P --> Q["重新计算 readiness / replan 分级"]
  Q -->|更多工作| F
  Q -->|required Task 全部 INTEGRATED| R["FINALIZING：合入目标分支漂移 · 最终回归 · completion gates · CompletionReport"]
  R --> S["READY_FOR_APPROVAL →（交付 Approval + Delivery；开了 PR 的等合并）→ COMPLETED"]
```

## 8. Scheduler、AgentFactory 与 Attempt 启动

### 8.1 Readiness 与 admission
- MissionController 在每次相关事件（stage 变化、Approval 变化、Question 解决、PlanRevision 批准）后重算受影响 Task 的 readiness，写入 `task_stages`；不以轮询为主要触发——兜底巡检（SWEEP-1）在每 60 秒的对账 tick 之后给每个 `EXECUTING` 的 Mission 再请求一轮调度，只为补上丢失的一轮；情况没变时这一轮不重复写拒绝（细则与限制见 GLOSSARY "调度兜底巡检"）。
- Scheduler 从 READY Task 中按 policy 选取：并发上限（Mission 级与 provider 级）、剩余预算、优先级（critical path 优先，可由 DecisionEngine 排序）、provider 可用性。
- Admission 是事务性的：写 `attempt_bindings`（seq、branch、agentSpecId、contextPackageId）后才调用执行内核；重复 admission 由 `orchestrationRequestId` 幂等。

### 8.2 AgentSpec（执行合同，不是人格）

```yaml
agentSpec:            # 内容寻址：id = sha256(spec)
  role: Senior Frontend Engineer
  capabilities: [react, typescript, accessibility]
  provider: codex
  model: selected-by-policy
  reasoning: high
  permissions:
    write: [src/frontend/**]        # 验证时以 diff scope 强制（G2）
    network: restricted
    tools: [shell, git-readonly]
  budget:                           # maxRuntimeMinutes 仅约束本次 Attempt；maxTokens 是整个 Task 跨所有 Attempt 的新 token 上限（D88 2026-11-12 修订 ③）
    maxRuntimeMinutes: 45
    maxTokens: optional
  workspace:
    strategy: attempt-worktree      # 从集成基线创建
  contextPackage: ctx_<sha256>
  task: task_...
  submissionContract: axiom-submission-v1
```

`maxAttempts` **不在** AgentSpec 里，它是 `Task.retryPolicy`（B4）。

### 8.3 选择顺序
1. 过滤不可用或无权限的执行者（provider 未安装/未登录、policy 禁用）；
2. 按 Task capability、风险等级、成本、延迟、用户偏好评分（DecisionEngine，advisory）；
3. 选择 provider / model / reasoning；provider 能力分级见 §17；
4. 记录选择依据与 fallback 顺序（写入 AgentSpec 与 AuditEvent）；
5. Scheduler 获取并发/预算许可；
6. attempt-launcher 调用现有 `startLocalWorker`（`orchestration.workerStart` 的 service 层）。

### 8.4 Attempt 启动的内核接入（D14）
- Control Plane 不是终端。基线中的 #22555 已把 caller 统一为 party（pane key 或 Orca session id 均可绑定 Run），因此 Control Plane 以 **session party** 参与：每个 Mission 一个合成 Orca session id（持久化在 `missions`），用它创建 Run 并作为 `run:<runId>` 的 coordinator；进程内直接构造 `OrchestrationSessionCaller` 调用 `startLocalWorker`，dispatch creator 用既有 `{kind:'system'}`；`workerStart` 以 additive 方式增加可选的直供 `worktreeId` / `branchNameOverride`。旧客户端不传即行为不变（D14）。
- 分支与 worktree：`axiom/attempt/<taskId>/<seq>`（seq = 该 Task 的 Attempt 序号，由 Control Plane 递增）。D6 原文用 `<attemptId>`，但 dispatch id 在 worktree 创建之后才存在，故改用序号；`attempt_bindings` 记录 `dispatch_id ↔ seq ↔ branch`（D6a）。
- Mission Run 内的 `workerStart`/`dispatch` 只接受 Control Plane 调用；`nestedWorkerMaxDepth` 固定 1；Worker 派生子工作只能走 `REQUEST_SUBTASK`。

## 9. Context Engineering

ContextPackage 是可寻址（`id = sha256(manifest)`）、可复现、最小充分的信息集合：

| 强制包含（确定性） | 排序候选（DecisionEngine 可参与） |
|---|---|
| Task spec 与 acceptance criteria；所属 PlanRevision 摘要与相关 ACCEPTED Decision；权限、预算、提交合同；仓库规则（AGENTS.md 相关节）与验证命令；安全约束；上一 Attempt 的失败证据（NEEDS_FIX 时） | 直接依赖 Task 的 Artifact；精选源码文件与接口；相关测试；HANDOFF 内容 |

规则：不注入完整 Mission 历史或其他 Agent 的 transcript；token 预算由 policy 给定，超出时先裁排序候选；manifest 与内容都进 Artifact 存储，Attempt 可审计复现。ContextPackage 渲染为 Worker 的首条 prompt（替换 Orca 的 `buildDispatchPreamble` 文本，投递与观测机制保留）。

## 10. 通信模型

| 类型 | 谁可发 | 典型接收者 | 用途 |
|---|---|---|---|
| `INFORM` | Worker、Control Plane | 受影响 Task 的订阅者 | 状态或兼容性变化 |
| `REQUEST` | Worker | MissionController | 资源、权限、Control Plane 动作 |
| `QUESTION` | Worker、Control Plane | 指定 Agent / specialist / 人类 | 阻塞性问题 |
| `DECISION` | Control Plane | 依赖该 Decision 的 Task | 决策通知；正文在 `decisions` |
| `BLOCKED` | Worker | MissionController | 无法继续执行 |
| `HANDOFF` | Worker | 下游 Task/Agent | 产物与责任交接 |
| `REQUEST_SUBTASK` | Worker | MissionController | 请求新范围工作 |
| `SUBMISSION` | Worker | VerificationService | 不可变候选 + 报告 |

- 每条消息携带 `missionId` 与相关 `taskId / attemptId / decisionId / artifactId`；摘要在消息，详细内容在 Artifact。
- 路由：按对象关系（依赖边、HANDOFF 目标）与订阅为主，DecisionEngine 评分为辅；不全局广播。
- 持久化复用 Orca `messages`/`deliveries`/唤醒机制，产品类型放 `payload.axiom.type`（D9）；映射表见 `orca-mapping.md` §3c。Worker 不得发出 `merge_ready`、`dispatch`、`decision_gate`。
- Worker 通道：`axiom attempt submit | ask | blocked | handoff | inform | request | request-subtask | check`，调用方身份由宿主核实（D73：终端 / 会话 → Dispatch → 进程代次）；stale / duplicate / mismatched / unauthorized 由 Orca 既有拒绝码与 `mutation_receipts` 幂等处理（D11 修订、D73、D16）。
- Control Plane → Worker 的回复（answer、DECISION）投递到 `dispatch:<attemptId>` mailbox，复用 Orca 的 nudge 与长轮询。

## 11. Verification 设计

### 11.1 独立性与环境
- VerificationService 独立于实现 Worker，绑定一个不可变 Candidate（commit + tree hash）。
- 在**独立的验证 worktree**中执行：从 Candidate commit 检出（G1），不在 Worker 的 worktree 内运行；验证结束后 worktree 可回收，日志与报告进 Artifact 存储。

### 11.2 分层
1. **Deterministic checks**：测试、lint、typecheck、build、迁移检查、安全扫描；命令来自仓库规则与 Task 要求，记录工具版本；
2. **Acceptance checks**：逐条核对 acceptance criteria，每条给出证据引用；
3. **Diff inspection**：scope 越界（写入未授权路径 → FAIL，这是 V1 权限执行的主要手段，G2）、危险改动、遗漏测试、生成文件；
4. **Artifact inspection**：契约、截图、报告是否齐全且符合 schema；
5. **Reviewer（LLM，advisory）**：V1 不启用（D82、DEF-40）；启用后做语义与开放式审查，只能对 INCONCLUSIVE 给出收敛建议；
6. **Escalation**：不一致或低置信度 → HUMAN_REVIEW（V1，D82；SPECIALIST_REVIEW 保留给 DEF-40）。

### 11.3 规则
- 不采信 Worker 自述；deterministic FAIL 不可被任何 LLM 语句推翻。
- 每个 VerificationRun 记录：candidate、命令与工具版本、每项 check 的 `pass / fail / inconclusive / skipped`（skipped 须给策略依据）、证据位置、覆盖的 acceptance criteria、verifier 身份、未解决风险。
- 非代码 Task（研究、文档、契约）：deterministic checks 可为 N/A，verdict 依据 = Artifact 存在性 + schema 校验 + acceptance 评估（Reviewer advisory）+ policy 要求的人工确认（G7）。
- 写入范围：V1 默认 sandboxed 姿态，由 harness 沙盒把写入限在 Attempt worktree、网络关闭（D63 当前全文），验证时再做 diff scope 检查；选用 bypass 后备时只剩 diff scope 检查，并写入 CompletionReport 的风险栏。

## 12. Integration 与交付治理

### 12.1 分支模型（D6，含 §8.4 修正）
- 集成基线：`axiom/integration/<missionId>`，创建自目标分支，IntegrationController 独占写入；
- Attempt 分支：`axiom/attempt/<taskId>/<seq>`，从当前集成基线创建；
- 目标分支：用户指定（默认仓库默认分支）；Delivery = 把集成基线交到目标分支：有远程时开 PR，没有远程时本地快进合入（D92 d、h）；
- 目标分支与集成基线都是受保护分支：Worker Attempt 永不直接合入。

**现状（REMOTE-1a）**：目标分支在远端有对应分支时（目标分支配置的上游；没有配置而仓库有 `origin` 时是 `origin` 上的同名分支），`axiom.mission.start` 先只取这一条分支（不取标签、不递归子模块、关仓库的 hooks），集成基线建在取到的提交上而不是本地分支上，基线审计的 `after.target` 记下远端、分支、取到的提交，以及本地分支比它多、少几个提交；本地的同名分支不被改动（D92 j）。取不到、配置的上游在远端已不存在、或本地分支有远端没有的提交而调用方没有确认时拒绝开始（`target_remote_unavailable`、`target_remote_branch_missing`、`target_local_ahead`），不建集成基线，Mission 仍是 `PLANNED`。没有远端对应分支时与以前相同。收尾时再取一次，收尾判定对着取到的提交比较。规划发生在开始之前，Planner 读的仍是本地分支；页面上的确认由 REMOTE-1b 做了（被 `target_local_ahead` 拒绝后弹确认框，确认才带着 `acknowledgeLocalAhead` 再开始；Integration 块显示起步的远端分支、提交与本地分支的差距），交付前的那一次取与推送由 REMOTE-2a 做了（见交付一节的“现状（REMOTE-2a）”）。

### 12.2 批次流程（V1：每批一个候选，D5）
1. `INTEGRATION_READY` 候选按验证通过的先后排队（M4-2b：Scheduler 每一轮在重算就绪之后调用 `requestIntegrations`，按 Task 最近一次进入 `VERIFIED` 的审计序号发请求；回到 `INTEGRATION_READY` 而请求已经结束的 Task 重新入队，`pending` / `running` 的请求不动）；队列是 outbox 里的 `integration.apply`，同一 Mission 一次一个，单一 IntegrationController 串行处理，批次的记录在它动手时写入（`APPLYING`）；
2. `APPLYING`：内核从当前基线建临时工作树（分支 `axiom/integrating/<batchId>`），合并在游离 HEAD 上做（`merge --no-ff <candidate>`）：临时分支留在基线上，随工作树由内核删除；合并 commit 固定到 `refs/axiom/batches/<batchId>/merged`。git 无法自动合并 → `CONFLICT`：候选 SUPERSEDED，原 Task → `NEEDS_FIX`；修复 Attempt 的分支由 Control Plane 从当前集成基线建，`merge --no-commit` 旧候选并留下冲突标记，ContextPackage 携带冲突证据（D79）；
3. `TESTING`：同一次执行接着在合并 commit 上跑合并树回归（D92 b）——`setupCommands`、该 Task 自己的验收命令、`integrationGates`（缺省取最高一档门），差异门与防篡改门不再跑——记成属于这个批次的 VerificationRun（`batch_id`），不进人工处置；没有结论（环境问题，或临时工作树已不在合并 commit 上）时批次留在 `TESTING`，有界重试，仍不行按 §6.7 末段处理；失败 → `FAILED`：候选 SUPERSEDED，原 Task → `NEEDS_FIX`，修复 Attempt 从失败批次的合并 commit（`refs/axiom/batches/<batchId>/merged`）继续、带失败的回归证据；需要动 Task scope 之外的文件时只在当前 PlanRevision 已授权的范围内扩大（`scope_extended`），否则问人（D79）；
4. `PROMOTABLE`：风险分级（迁移、权限/安全敏感路径、依赖变更等由 policy 规则判定）；分级记下来，交付批准时给人看；V1 不在批次上等批准（D92 a）；
5. `PROMOTED`：临时工作树还回去之后，执行器再看一眼请求（Mission `EXECUTING`、Task `INTEGRATION_READY`、候选 `ACTIVE`；否则不动，稍后再来），确认没有工作树检出集成分支，把集成基线 fast-forward 到合并 commit（`update-ref <合并 commit> <批次的 base>`，不运行仓库 hooks），然后在一个事务里记批次 `PROMOTED`、Task → `INTEGRATED`、审计 `integration.batch_promoted`；触发下游 readiness 重算。分支被检出（`integration_branch_checked_out`）、不在批次的 base 上（`integration_head_moved`）或读不到时这一次执行失败，批次留在 `PROMOTABLE`，下一次从这里接着做，不重新合并、不重跑回归；ref 已动而事务没记上时，下一次执行或重试用尽时按 ref 补记（§6.7）。
6. 候选 commit 固定到 `refs/axiom/candidates/<id>`；集成基线的期望 SHA 记库——Mission 启动时的审计事件 `integration.base_created` / `integration.base_reused`，之后是最近一次 `integration.batch_promoted`——每个批次开始前核对，不一致即停（`integration_head_unexpected`，D79）。
不做 `git reset --hard`：失败批次只留下它固定的合并 commit（`refs/axiom/batches/<batchId>/merged`），不回退基线。

### 12.3 目标分支漂移
用户在 Mission 期间可能继续提交到目标分支。`FINALIZING` 时把目标分支 HEAD 作为特殊候选合入集成基线并跑回归，只对齐这一次，执行过程中不追（D92 e）；冲突或回归失败时没有肇事候选，由 Control Plane 建 FIX_TASK，Mission `FINALIZING → EXECUTING`（D70、D79）。

**现状（M4-6a）**：对齐还没有做。收尾只读地比较两个分支：集成分支包含目标分支的最新提交时继续评估完成门禁；不包含时 Mission 停在 `FINALIZING`，收尾记录写明原因 `target_branch_moved` 与两边的提交，待处理项里出现一条只能取消的阻塞项，巡检每分钟重看一次，原因消失后自行继续。对齐、对齐失败后的修复 Task 与回边 `FINALIZING → EXECUTING` 是 M4-6b。

### 12.4 交付
`axiom.mission.deliver`：在交付 Approval 之后执行。有远程时推集成分支并开 PR，Mission 进入“已交付、等合并”，只读地把 CI 与评审状态读回来当证据；PR 合并才 `COMPLETED`；CI 失败、要求修改、冲突或被关闭成为待处理项，由人决定（D92 d；这个状态的名字在做 PR 交付时定）。没有远程时只在能快进、且目标分支没被任何工作树检出时本地合入，成功后 `COMPLETED`，否则停下问人（D92 h）。CompletionReport 记录 promoted commits。只有 PROMOTED 的候选计入完成度。

**现状（M4-8a）**：目标分支没有远端对应分支时的本地快进已实现（`axiom.mission.deliver`，只许桌面调用）。交付前再核对一次 Approval（是这个 Mission 最新的一份、`inputs_hash` 等于当前报告、没有过期），再对着 git 核对集成头与目标分支都在报告记下的提交上；目标分支不在那个提交上就 `READY_FOR_APPROVAL → FINALIZING` 重做收尾（D70）。目标分支被某个工作树检出、仓库设了 `merge.verifySignatures`（集成提交没有签名）、集成头与库里的记录不符时停下：不写 git，审计 `mission.delivery_stopped`，待处理项里出现一条只能取消的`delivery_stopped`，原因消失后同一份 Approval 仍可用。写目标分支之前先提交审计 `mission.delivery_started`；写用带旧值的 `update-ref`，不带配置覆盖（仓库自己的 hooks 照常运行），reflog 写明 Mission；成功后同一个事务里 Approval `CONSUMED`、Mission `COMPLETED`。“有远程就停下”随 REMOTE-2a 退役：Henry 2026-11-28 定了远端交付做进 0.1（D89 的修订行）；目标分支有远端对应分支时走下一段的远端交付，没有对应分支时照旧本地快进，仓库另有别的远端也一样（D92 j：“都没有就按没有远端走”）。不另写第二份 CompletionReport（验证者的细则，Henry 可推翻）：快进不产生新提交，报告里的 `commits.integrationHead` 就是目标分支最后所在的提交。

**现状（REMOTE-2a）**：目标分支有远端对应分支时，交付在同样的 Approval 与集成头核对之后再取一次那条分支。取不到就停下（`target_remote_unavailable`，带一个固定的类别词）；远端分支不在收尾记下的提交上，或对应分支在收尾之后出现、消失、换了一条，就 `READY_FOR_APPROVAL → FINALIZING` 重做收尾。都对得上时先提交审计 `mission.delivery_started`，再把批准的那一个提交推成远端的 `axiom/integration/<missionId>`：不强推、不设上游、不带标签、不跑仓库的 hooks。推上去之后同一个事务里 Approval `CONSUMED`（outcome `pushed`）、Mission `AWAITING_MERGE`；推送没有被确认时停下（`push_failed` 加类别词），git 的输出不离开执行推送的那个函数，同一份 Approval 仍可用。`AWAITING_MERGE` 占着仓库与目标分支，可以暂停、阻塞、失败、取消。开 PR 由 REMOTE-2b 做了（下一段）；读回评审的状态由 REMOTE-3a 做了（再下一段）；读到合并并 `COMPLETED` 随 REMOTE-3b，在那之前没有别的路离开它。

**现状（REMOTE-2b）**：推送成功之后、在同一次 `axiom.mission.deliver` 调用里，交付接着开 PR（GitLab 上是 MR）：头分支 `axiom/integration/<missionId>`，目标是远端的对应分支。平台只按 `origin` 的地址或用户自己配置的登录认（D89 的 2026-11-30 修订）：github.com、gitlab.com、bitbucket.org 与 Azure DevOps 云端按地址；别的主机先后问内核的 GitLab、GitHub 适配（也就是 `glab`、`gh` 是否登录了那台主机），Gitea 只在主机就是 `ORCA_GITEA_API_BASE_URL` 所配的那台时才问；对应分支不在 `origin` 上、本地路径、Azure DevOps Server 与没人登录的主机都不认。认下来之后先查登录，没有登录就什么都不发。标题与正文是批准过的那份完成报告的纯函数（按报告的 sha256 重新读出并校验）：模型或人写的每段文字先单独依次过 `redactContext` 与内核的 `redactString`，再截断，再放进代码块，拼好的正文不再脱敏（跨行匹配的脱敏规则否则会把代码块的结束围栏换掉）。直接调内核各平台适配的 `createReview`（不经 `createHostedReview`：它要求头分支是检出的分支），那条分支已有的 PR 复用。结果只记一条审计：`mission.review_opened`，或 `mission.review_unavailable` 加八个固定原因词之一；平台或 CLI 说的话不进审计、错误和 RPC 应答。两种结果下 Approval 都保持 `CONSUMED`、Mission 都保持 `AWAITING_MERGE`；没开成时用同一份（已用掉的）Approval 再交付一次只重跑开 PR 这一步，记下 `mission.review_opened` 之后再交付不再开评审，只读一次它的状态（REMOTE-3a，下一段）。不拼链接、不开浏览器（D82 的 2026-11-30 修订）；推送与开 PR 都在调用里完成，不经 outbox（D87 的 2026-11-30 修订）。0.1 只有 github.com 上的 GitHub 记为已验证。

**现状（REMOTE-3a）**：Mission 在 `AWAITING_MERGE` 等待、而且记下了评审的编号时，Control Plane 只读地把评审的状态、CI 与评审结论读回来（D92 d）：经开出这个评审的那个内核适配按分支并带上记下的编号读；先查登录，没有登录就不向平台发任何请求。既有的 60 秒 tick 上每个 Mission 最多 5 分钟读一次，用同一份（已用掉的）Approval 再交付一次则立刻读一次。看到的东西只在有变化时记一条审计（`mission.review_observed`，或 `mission.review_unreadable` 加 `not_signed_in`、`unreadable` 之一）；平台返回的文字和抛出的错误不保存、不进日志，只留封闭词表里的词与提交号。待处理项仍是 `awaiting_merge`、只能取消，句子写明检查、评审结论、冲突，以及被关闭、已合并、平台上已不是这个评审、读不到时人该做什么。这一步不改 Mission 的状态与 Approval，不往平台写任何东西；读到已合并也只显示，`COMPLETED` 随 REMOTE-3b。0.1 只有 github.com 上的 GitHub 记为已验证。

## 13. Replanning

不是每完成一个 Task 就重规划。触发器由 RulesEngine 分级（DecisionEngine 可给建议，规则拍板）：

| 分级 | 触发 | 动作 |
|---|---|---|
| `NO_REPLAN` | 正常成功、局部可自动修复的失败 | 无 |
| `MINOR_ADJUSTMENT` | 单 Task 修复、依赖微调、AgentSpec/ContextPackage 调整、集成失败修复的 scope 扩展（D79）、FIX_TASK 创建（只用于没有肇事候选的失败）、REQUEST_SUBTASK 批准 | `axiom.task.create/cancel`、edge 更新；记录 rationale，不新建 PlanRevision |
| `MAJOR_REPLAN` | Goal 变更、架构假设失效、关键依赖不可用、同一 Task 连续 N 次失败或跨 Task 系统性失败、集成冲突扩大 | Mission → `REPLANNING`；Replanner 生成新 PlanRevision proposal → 批准 → 旧 revision SUPERSEDED（§6.2 的继承/取消/重绑规则） |

V1 只实现人发起的 `MAJOR_REPLAN` 闭环（D8 修订 2026-10-25）：人改 Goal，或在待处理项（如 `BLOCKED(retry_budget_exhausted)`）里选"重新规划" → Replanner 提出新 PlanRevision → 人批准 → 旧 revision SUPERSEDED。上表 `MAJOR_REPLAN` 一行的其余触发器在 V1 不自动判定，由人发起；自动分级并进入 `REPLANNING` 放到 V2（DEF-36）。`MINOR_ADJUSTMENT` 一行是 Control Plane 的确定性动作，照常记审计。

## 14. Human Governance

人工参与集中在少数高价值节点：PlanRevision 接受（可按 policy 自动）；需求歧义与产品选择（Question/Decision）；权限或预算提升；数据迁移、删除与不可逆操作；安全敏感改动；最终交付（V1 唯一的批准点，D92 a）；多次自动修复仍失败；系统无法给出高置信度判断。

Approval（D7）：
- 独立存储于 `approvals`：`action_kind`、`inputs_hash`（精确输入摘要）、风险、`requested_by`、`expires_at`、resolver、resolution、`outcome`（执行结果）、`executed_at`；
- 单次使用：`GRANTED → CONSUMED`，执行动作时校验 inputs hash 一致且未过期；一句「批准了」不能复用；
- 不复用 Orca decision gate（它不校验 options、无 pending 守卫、无 resolver/expiry）；gate 只承载无活跃 Attempt 的 Task 级 QUESTION（D7a）；Worker 运行中的提问走 `axiom attempt ask`。
- 现状（M4-7a）：只有交付 Approval 的请求、撤回与读取（`src/main/axiom/approval/`，ApprovalGateway 的第一部分）。记下收尾 `ready` 的同一个事务里由 MissionController 请求一份 `delivery`、`PENDING` 的 Approval，`inputs_hash` 就是完成报告的哈希（报告里有 Mission、目标分支、两个提交、每个 Task 与门禁），72 小时后到期；请求失败则收尾记录与状态一并回滚。取消 Mission 撤回 `PENDING` 的请求。
- 现状（M4-7b）：人在桌面上批准或拒绝这份交付 Approval（`axiom.approval.grant` / `axiom.approval.deny`，只许桌面调用；批准人记 `user`，审计另记调用来路）。批准时核对它仍是 `PENDING`、Mission 处在 `READY_FOR_APPROVAL`、`inputs_hash` 等于当前收尾记录的报告哈希、并且没有过期；过期的请求记为 `EXPIRED`，为同一份报告另请求一份，这一次批准被拒绝。拒绝使 Mission 进入 `BLOCKED(delivery_denied)`。Mission 每次离开 `PAUSED`，未关闭的交付 Approval 的到期时间顺延这次暂停的时长（D70 第 4 条的 Approval 部分；阻塞的时间不停表）。启动恢复时标记过期（16.1 第 2 步，M4-4）尚未实现。
- 现状（M4-8a）：交付时再次核对这份 Approval（最新的一份、`inputs_hash`、到期），交付成功的同一个事务里消费：`GRANTED → CONSUMED`，写 `outcome`（`fast_forwarded` 或 `up_to_date`）与 `executed_at`，审计 `approval.consumed`（带目标分支与前后两个提交）。到期的 `GRANTED` 不换状态（现行生命周期只有 `GRANTED → CONSUMED`）：为同一份报告另请求一份，审计 `approval.lapsed`，这一次交付被拒绝。

## 15. 产品界面

M1 已提供 Mission Home 与内嵌 Task 列表，并提供最小 Plan review（提案 Tasks / edges、批准与拒绝）；其余完整视图留待后续里程碑。

**现状（M4-5b、M4-11a）**：Mission 页另有两个只读的块——集成块（集成分支、记录的头、每个 Task 的批次；合并树回归在 Task 页的验证记录里），以及“收尾”块（最近一次收尾记录的结论、被比较的两个提交、完成门禁逐项；有完成报告时按需读取，核对它就是收尾记录写下的那一份之后按结构显示，报告里的文字一律是纯文本）。D71 把完成报告列为 Mission 对话里的一张卡；对话建成之前，报告放在 Mission 页。批准与交付的控件还没有（M4-11b）。**现状（M3-09-4c-2b）**：Mission 页还有一个可编辑的 Policy 块——显示并发上限与验证的设置（setup 命令、各风险档的门、合并树上的门、时间预算），Mission 未结束时可在原地修改，保存前弹确认并列出改了哪几项；写入仍只经 `axiom.policy.update`（`desktop_only`，D78），页面随后显示重新读到的 policy。**现状（M3-09-4c-2c）**：Policy 之后还有 Providers 块——显示谁规划、谁干活、不允许哪些 provider、是否只用已认证的组合，Mission 未结束时可在原地修改，保存走同一个确认框、同一条写入路径；表单打开时读一次 `axiom.policy.show` 的 `providers`，列出已保存的 policy 下每个 provider 能否规划、能否做各风险档的 Task 及不能的原因；待处理项“没有可用 provider”带一个打开这个表单的按钮。**现状（M3-09-4c-2d）**：Providers 表单里每个角色另有模型与力度两个下拉（界面上力度叫“推理强度”）——模型取内核自带的列表，力度只列内核启动检查对该 provider 与模型接受的档；角色的 provider 换成别家时，该角色的模型回到提供方默认并在确认框里列出；写入仍是同一条路径，只改动改过的字段。主进程相应的一处修正：角色的模型只跟着角色自己的 provider，实际选中的是另一家时用那一家自己的模型（D82 的 2026-11-28 修订）。

**V1 形态（D71）**：主视图是 **Mission 对话**。项目用 Orca 的 Add project 添加；Mission 从 Orca 新建工作区卡片的 Mission 模式发起（目标、完成条件、限制、资料，agent 默认自动分配）。对话由 native chat 组件渲染，只出现 Control Plane 的卡片（目标确认、澄清问题、计划、审批、验证结果、"你不在时"摘要、完成报告）和一个不持有状态的主助手；Worker 不在对话里发言，对话记录不是权威状态，人的权威动作只在卡片上。下面第 1 项的内容由对话顶部的状态行与右上角面板（等你处理、进度、产出、本次用到）承担，第 2–7 项是从侧边栏项目名旁 ⋯ 菜单进入的详情页。侧边栏、状态栏、通知、活动流与看板复用 Orca 现成件，在原组件上加模式，不复制。

Mission-first。视图：
1. **Mission Home**：Goal、总体状态、进度、风险、待处理项、下一步；
2. **Plan & DAG**：PlanRevision 版本、Milestone 分组、依赖图与 critical path；
3. **Task Detail**：spec、criteria、stage 历史、AgentSpec、Attempt、Submission/Candidate、VerificationRun；
4. **Attempts / Fleet**：运行中 Attempt、liveness、工作区、预算消耗、阻塞；
5. **Verification & Integration**：验证队列、集成批次、冲突、回归结果；
6. **Decisions & Approvals**：决策历史、待处理 Approval（含精确动作、风险、过期）；
7. **Developer Workbench**：终端、编辑器、diff、浏览器、日志（钻取视图）。

规则：UI 状态非权威，乐观更新必须对账；高风险动作要有后果文案；验证证据与未解决风险可见，不藏在「成功」后面；stage 展示文案一一映射（`SUBMITTED` = 「已提交，待验证」，Orca `completed` 不得显示为「完成」）；不用「Mission Control」作 UI 标签。遵循 `docs/STYLEGUIDE.md` 与既有 design tokens / shadcn primitives。

## 16. 可重启性、预算、证据存储与安全

### 16.1 Reconciliation（G5）
RecoveryService 在启动与周期性运行：
1. M2-08 已实现 Attempt 恢复子集（停止重试的内核边界见 control-plane.md §4 Recovery）：对所有非终态 Attempt（Orca `starting / ready / stopping / start_unknown / stop_unknown`）经 `workerShow`/`inspectWorkerTerminal` 取 liveness：`live` → 保持；`exited` → 按 Orca 结算为 FAILED/STOPPED → Task `NEEDS_FIX`/`BLOCKED`；`unverifiable` → 保持 RUNNING、启动 policy 计时器；
2. 重驱队列：`verification_runs` 为 RUNNING 者重新 QUEUED（验证进程随应用死亡）；`integration_batches` 为 APPLYING/TESTING 者丢弃临时分支后重新 QUEUED；过期 Approval 置 EXPIRED；
3. 以 `runs.consumer_generation` 续接 `run:<runId>` mailbox 消费；
4. Scheduler 完全从 `task_stages` 重算 readiness；不存在需要恢复的内存态。

M1（`src/main/axiom/recovery/recovery-service.ts` 与 `control-plane-boot.ts`）实现步骤 2–4 的 Mission 恢复子集：加载 Mission、校验 Run 绑定、按持久化 generation 续接 mailbox 并重算 readiness（步骤 2 的验证/集成队列与 Approval 尚无 M1 写入者，后续里程碑接入）。

### 16.2 预算（G3）
| 层级 | 维度 | 执行 |
|---|---|---|
| Mission | 总 wall-clock、总 Attempt 数、总 token/成本（provider 可报告时）、并发上限 | Scheduler admission；超限 → Mission BLOCKED + Approval 请求 |
| Task | `retryPolicy.maxAttempts`、单 Task 总时长 | admission 与 Attempt 结算 |
| Attempt | `maxRuntimeMinutes`（映射 `workerStart.timeoutMs`）、token（可报告时） | 执行内核超时 → STOPPED |
预算上调是 Approval 动作；`mission_policies` 里的已批准上限是可持久化的比较基准。V1 对 token/成本只做 best-effort 记录（Claude/Codex 结构化会话可得），wall-clock 与 Attempt 计数是确定性执行的依据。

### 16.3 证据与 Artifact 存储（G4）
内容寻址目录 `<userData>/axiom/artifacts/<sha256>`；`artifacts` 表只存元数据、hash 与关联 id；大日志、测试输出、截图、报告、ContextPackage 内容、CompletionReport 都在此；保留策略按 Mission 生命周期，INTEGRATED/COMPLETED 后的证据不删除。

### 16.4 安全
- 秘密不进 ContextPackage、日志、Artifact、错误信息；Worker 使用用户既有的 provider 认证；
- Mission Intelligence 与 Worker 的 LLM 调用都经现有 provider 适配层，不新增 provider 凭据存储；V1 唯一新增的密钥是可选的 Jev BYOK（存 Orca secret store，只回 `hasApiKey`，只在 Control Plane 调用，D60）；
- 人做的决定只接受桌面应用（D78）：`desktop_only` 方法拒绝任何非 `desktop` 调用方（`caller_not_desktop`），出处由调用方推出；Mission Agent 会话另被拒绝 Orca 的非 `workspace` 层级；
- Worker 默认 sandboxed 姿态（`workspace-write`、网络关闭、写入限 Attempt worktree）+ 审批桥；bypass 只作 policy 显式后备并进 CompletionReport 风险栏；`third_party` 仓库只许 sandboxed（D63 当前全文）；
- `orchestration.reset` 与所有破坏性 Git 操作纳入 Approval；集成与验证从不 `reset --hard` 用户分支；
- 权限执行边界见 §11.3。

## 17. Provider 能力分级（G10）

| 等级 | Provider | 观测能力 | 影响 |
|---|---|---|---|
| A · 结构化会话 | Claude Code、Codex | 结构化 turn 事件、transcript、更可靠的 liveness 与 token 统计 | 可承担高风险 Task；Mission Intelligence 优先使用 |
| B · PTY 注入 | Antigravity（原 Gemini CLI）、OpenCode 等 | agent status hooks/plugins、终端回读 | 可承担一般 Task；policy 可限制高风险 Task 只用 A 级 |

Worker 通过 `axiom` CLI 汇报的协议对所有 provider 一致。

## 18. 源码改造策略

### KEEP AS EXECUTION KERNEL
terminal / PTY / daemon / orcad；Git / worktree / source control；provider adapters / agent hooks；SSH / WSL / relay；Runtime RPC / CLI client；agent status；orchestration 的 Run（容器）、dispatch/worker、messages/deliveries、调用方身份核实（D73）、gates（QUESTION）、federation；editor、diff、terminal、browser 工作台。

### MODIFY（全部 additive）
- orchestration schema：迁移 v43 起新增 Axiom side tables（`orca-mapping.md` §6）；**不改既有 CHECK 枚举**；SCHEMA-1 起 Axiom 自己的结构变更是 `axiom_schema` 里有编号的步骤（`db/schema/axiom-schema-steps.ts`，D93），排在内核那条链之后，内核的 `SCHEMA_VERSION` 不再为 Axiom 增长；印记比本版本新的库不启动 Control Plane，相关请求以 `axiom_schema_newer` 拒绝（SCHEMA-2）；
- RPC：新增 `axiom.*` 命名空间（`orca-mapping.md` §4c），纳入契约栅栏与幂等收据（D15）；
- `workerStart` / `startLocalWorker`：system principal 与直供 worktree（D14）；
- messaging：`payload.axiom` 语义、Worker 禁发类型的拦截；
- 拦截点：Mission 管理对象上的 `taskUpdate`、`workerStart`/`dispatch`、`reset`、`gateCreate/Resolve`、`runUse --takeover-legacy`、带 `deps` 的 `taskCreate`（统一守卫模块 `src/main/axiom/admission/`）；
- preamble：以 ContextPackage 渲染替换文本；skills：新增 `axiom` skill；
- dashboard / sidebar / app shell：Mission-first；CLI：`axiom` 命令族。

### REPLACE OR HIDE（M0）
品牌、图标、文案、onboarding；app id、bundle id、URL scheme、可执行名、CLI 名；updater、telemetry、crash/feedback、changelog/nudge、kill-list、marketplace、skills 安装源、star 提示；login/relay/push 置于默认关闭的 flag 后；artifact 分享（代码强制 onorca.dev 域）禁用；`mobile/`、`cloud/` 移出默认构建；orchestration「实验性」开关删除。完整清单与验证策略见 `orca-mapping.md` §7。

### Control Plane 插入点

```text
Mission UI / axiom CLI
  → Runtime RPC registry（axiom.* 方法，栅栏 + 幂等）
  → src/main/axiom/ 服务（强类型，注入 OrchestrationDb）
  → 单事务写 Axiom side tables + 调用 Orca 结算/生命周期函数
  → attempt-launcher → startLocalWorker → worktree / terminal / session
  → run:<runId> mailbox 的确定性消费者 = MissionController
```

代码落位与 `@ts-nocheck` 规则见 `orca-mapping.md` §8（D12）。

## 19. V1 边界（D8）

**必须有**：单个本地 Git repository 的 Mission 与 GoalRevision；repo analysis 与可审阅的 PlanRevision（PROPOSED → APPROVED）；Task DAG 与 acceptance criteria；Codex 与 Claude Code 两种执行者都能担任 Planner 与 Worker、两种角色各至少完成一次（D82）；动态 AgentSpec 与最小 ContextPackage；≥3 个 Task 并行执行；Worker 经提交报告交付改动、疑问与阻塞（D82；实时消息在 V1 之后）；`task_stages` 权威与 Orca 投影；独立 deterministic verification + NEEDS_FIX 循环；单一 IntegrationController、单候选批次、集成树回归、冲突与回归失败回原 Task 修复（D79）；`approvals` 表与交付审批（一次、绑定 commit，交付为 PR，D82）；人发起的 MAJOR_REPLAN → 新 PlanRevision 闭环（D8 修订）；DecisionEngine 接口 + RulesEngine；崩溃重启后全部对象与队列恢复；Mission-first UI 与执行工作台钻取；M0 网络出口隔离及自动化断言。

**暂不做**：多用户 SaaS；移动端；云端 fleet；自动生产部署；无边界递归 Agent；接入 Jev（D82，DEF-38）；干活中途的实时消息、审批桥、LLM Reviewer 与 LLM 监工（DEF-39、DEF-40）；第三种 provider（DEF-37）；replan 自动分级（DEF-36）；多候选集成批次；remote / federation / mixed-version 验证；复杂 marketplace；完全无人监督发布。

## 20. 实施路线

| 里程碑 | 范围 | 出口标准 |
|---|---|---|
| **M0 · Fork 与隔离** | 新身份（app id、bundle id、scheme、可执行名、`axiom` CLI）；updater/telemetry/feedback/changelog/nudge/kill-list/marketplace/skills 源/star 处置；login/relay/push 置 flag；artifact 分享禁用；LICENSE 与 Third-Party Notices；`package.json` license 字段；`mobile/`、`cloud/` 移出默认构建；空的 `axiom.*` 命名空间与 CLI 命令名注册；Controlled Acceptance Fixture 资格测试（许可确认、Node 22 + pnpm 10 固定工具链下的离线可复现检查、规模与时限门槛、预置场景 manifest，D18） | 打包产物冷启动 + 一次完整会话对 `onorca.dev` / `stablyai` / `posthog` / `api.github.com` 的请求数为 0（代理日志存档）；`verify:egress-allowlist` 通过；上游 CI 门（tc/test/lint）全绿；无 RPC/CLI 重名；fixture 候选通过全部硬门槛（否则切换到自有参考应用）并冻结 fixture manifest v1 |
| **M1 · Mission Facade** | 迁移 v43 side tables；`axiom.mission/goal/plan/task` 的 CRUD 与状态机；Mission ↔ Run（system principal）；admission 守卫；run mailbox 消费者骨架；RecoveryService 对 Mission/Goal/Plan/Task 的重启恢复；Mission Home + Task 列表 | 重启后 Mission/Goal/PlanRevision/Task/stage 不丢失；对 Mission Run 的直接 `taskUpdate`/`workerStart`/`reset` 被拒绝；`orca-mapping.md` §4b 全部拦截点有测试 |
| **M2 · Planning 与 Agent Factory** | Planner proposal contract 与 DAG 校验；plan 审批流；AgentSpec、ContextPackage、`attempt_bindings`；Scheduler 与预算；attempt-launcher；`axiom attempt *` 与 submit 结算路径；Candidate 快照 | 从 Goal 到 ≥3 个 Task 在 3 种 provider 上并行 RUNNING → SUBMITTED（M2 出口时的口径；D82 之后 V1 只保留两种 provider）；伪造/过期/重复 SUBMISSION 被拒且不改状态 |
| **M3 · Independent Verification** | 验证 worktree；deterministic checks；acceptance 评估；diff scope 检查；INCONCLUSIVE 交人处置（V1 无 LLM Reviewer，D82）；NEEDS_FIX 循环与证据注入 | 故意注入的测试失败被 FAIL 拒绝并自动生成修复 Attempt；FAIL 不能被 review 推翻（测试） |
| **M4 · Controlled Integration 与完成** | 串行合入队列（单候选，合到最新集成头）；集成树回归；CONFLICT / FAILED → 原 Task NEEDS_FIX（D79）；一次交付批准（绑定 commit）与 PR 交付（经 Orca hosted-review：用户自己的 `gh` / `glab` / REST，`gh` 不在时浏览器 compare 页；D82 2026-10-26 修订行），没有远程仓库时本地合入；PR 正文与提交契约带 Testing / Risk / How to revert（借鉴 Claude Code 团队审查流程，D82 2026-10-26 修订行）；交付前在最新目标分支上重放并回归（D82）；completion gates 与 CompletionReport（每个论断带证据 id，引用经确定性检查核对，DEF-10 ④）；全对象重启恢复；M4 基本完成后独立选定 Blind External Validation Fixture（D18） | 两个各自通过、合并后失败的候选：后集成的那个回到原 Task 修复并最终集成（D79）；未经批准不会交付；CompletionReport 能解释「为什么完成」；Controlled fixture 的全部 manifest 场景可复现 |
| **M5 · Replanning 与 DecisionEngine（V1 部分）** | 人发起的 MAJOR_REPLAN → 新 PlanRevision → 继承/取消/重绑（D8 修订；自动分级在 V2）；每次重新规划开新的 Planner 会话，只带目标、当前计划与证据摘要（D82 ②）；DecisionEngine 可替换性（接口与 RulesEngine 已在 M2 建成，M3 的 Supervisor 也用它） | Goal 变更触发新 PlanRevision，旧版本与理由保留；DecisionEngine 可被替换实现替代而核心状态机不变（测试） |
| **V1 之后** | 按 §23（D81 / D82）：V1.5 Axiom 开发 Axiom → V2 真实项目试用 → V3 自主维护；原 M6 的远端执行进 V2，federation / mixed-version / 多用户 / 手机端进 V3 | 各阶段开始前出里程碑计划 |

## 21. V1 成功标准

在 Controlled Acceptance Fixture（章程 §9，D18）上，用户只输入目标与约束，系统必须能够：

1. 生成可审阅计划与合法 DAG；
2. 并行运行 ≥3 个 Task；Codex 与 Claude Code 都能担任 Planner 与 Worker，两种角色各至少完成一次（D82）；
3. 在 Attempt 崩溃或 `unverifiable` 后正确恢复或安全重试，且不重复启动；
4. 拒绝把只有 SUBMISSION、没有验证证据的 Task 标为 INTEGRATION_READY；
5. 捕获一个故意引入的测试失败并完成 NEEDS_FIX 循环；
6. 处理两个单独通过但合并后失败的候选（后集成的那个回到原 Task 修复，D79）；
7. 在集成树上跑完整回归；
8. 对最终交付（推分支、开 PR）请求人工 Approval，并拒绝未批准动作（D82）；
9. 重启应用后保留 Mission、Task、Attempt、Decision、Evidence、Approval 与全部队列；
10. 给出「为什么 Mission 已完成」的证据链，而不是只显示所有 Agent 已停止；
11. 构建产物不向原厂端点发送任何请求；
12. 上述 1–10 按版本化 fixture manifest 可复现；随后在 Blind External Validation Fixture 上完成一次未经调优的端到端运行并记录结果，作为泛化证据。

## 22. 最终架构判断

```text
Mission Intelligence proposes
        ↓
Control Plane validates, persists and governs
        ↓
DecisionEngine selects fast paths (advisory)
        ↓
Orca-derived Kernel executes and observes
        ↓
Workers submit evidence
        ↓
Independent Verification accepts or rejects
        ↓
IntegrationController promotes, then delivers
        ↓
Human approves risk, not routine
```

护城河不是同时运行多少 Agent，而是把长期软件工程的**计划、执行、证据、决策、验证、集成和治理**连接成一个可重启、可审计的闭环。

## 23. V1 精简与之后的路线（D82、D81）

**V1（D82）**：Planner 是对话、只能提议；Worker 是黑盒（无界面一次性运行、沙盒、退出时由宿主提交）；验证是白盒（确定性检查，`INCONCLUSIVE` 交人）；串行合入 + 集成树回归；一次交付批准，交付即 PR；两种 provider（Codex、Claude Code，都能当 Planner 与 Worker，可交叉搭配）；replan 只由人发起；不接 Jev；agent 账号目录由 Axiom 单向配置、按允许名单启用，登录沿用 Orca 的账号系统（D83）。

**之后（D81）**

| 阶段 | 内容 | 条件 |
|---|---|---|
| V1.5 Axiom 开发 Axiom | 评测集与误放行率（DEF-33，含模拟 Worker 压测 DEF-10 ⑤）、仓库环境配置、第三种 provider（DEF-37）、Jev 失败归因（DEF-38 ①）、按需的 LLM Reviewer（DEF-40）、证据驱动的多 agent 辩论试点（DEF-41，含计划推演 DEF-10 ①）、仓库经验文件与 Lesson / 整合运行（DEF-17，含 Mission 记忆图 DEF-10 ②）、记分卡成本轴与 pass^k（DEF-18） | V1 验收通过 |
| V2 真实项目试用 | 按数据选 agent 与 skill 建议（DEF-38 ②③）、在有效场景启用多 agent 辩论（DEF-41）、自主度阶梯（DEF-35）、replan 自动分级（DEF-36）、多项目、容器 / VM 隔离、Skill Registry 与 skill 补丁（DEF-4）、harness 选档与定时整合（DEF-18 / DEF-17）；团队与成员记忆视数据而定（DEF-32）；干活中途的交互视需要（DEF-39） | V1.5 的指标达标 |
| V3 自主维护 | 事件触发的维护、中风险自动合并与回滚、Control Plane 无界面常驻、多人、手机端；参数化内化视 V2 数据（DEF-17） | 视 V2 的指标 |

原则：证据高于说法；模型提议、Control Plane 决定、人授权；不绑定模型或 harness；自主度按范围、凭指标挣来；记忆、skills 与 harness 可以进化，规则（权限、必需检查、审批、合入顺序）不进化。

---

## 修订记录（V1 → V1.1）

| 变更 | 来源 |
|---|---|
| 顶层对象 Project → Mission；RPC/CLI 前缀 `axiom`；仓库统一称 repository | D1、A6 |
| §3 新增 3.4「一个 Task 只有一个权威 stage」与 3.8「可重启」；删除「稳定后再评估合并两套投影」 | D2、B1、C1 |
| §4.2 补 Reviewer 角色与 Mission Intelligence 的运行方式；§4.5 明确不复用退役 coordinator、`promoteReadyTasks`、gate-as-Approval | A11、C2、C3 |
| §5 对象图新增 GoalRevision、TaskEdge、Submission、Candidate、Policy；Milestone 降级；Attempt 不新建表；映射表移至 `orca-mapping.md` | A3、A5、A7、A8、B5 |
| §6 全部状态机重写：Mission 增 PLAN_REVIEW/FINALIZING；GoalRevision/PlanRevision 生命周期与继承规则；Task stage 转换条件表；Attempt 改为投影并定义 unverifiable 处理；Verification review 不可推翻 FAIL；IntegrationBatch 增 AWAITING_APPROVAL 与 D3 规则；Approval 单次使用 | B2–B10、D3、D7 |
| §8 `maxAttempts` 移到 Task.retryPolicy；system principal；分支名改用 Attempt 序号（D6 修正）；nestedWorkerMaxDepth=1 | B4、C7、D14 |
| §9 强制包含集 / 排序候选集分离；替换 preamble | G9 |
| §10 八种消息 + Orca 映射 + Worker 禁发类型 + `axiom attempt` 通道 | A1、C5、C6、D9、D11、D16 |
| §11 验证 worktree、非代码 Task、权限执行边界、review 规则 | G1、G2、G7 |
| §12 分支模型、单候选批次、临时分支不 reset、目标分支漂移、Delivery | D4、D5、D6 |
| §13 V1 含 MAJOR_REPLAN 闭环 | D8（修订） |
| §14 `approvals` 表、单次使用、gate 仅 QUESTION | C3、D7 |
| §16 新增 reconciliation、预算三级、证据存储、安全 | G3、G4、G5 |
| §17 新增 provider 能力分级 | C12、G10 |
| §18 MODIFY 全部 additive、拦截点清单；M0 范围扩展 | C4、C9、C10、C14、C15 |
| §19/§20/§21 V1 边界与里程碑出口标准、成功标准按 A2 拆分并加网络隔离项 | A2、D8、G6 |
