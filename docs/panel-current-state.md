# bench 面板现状说明（给其他智能体的设计交接）

> 更新时间：2026-12-01
> 代码基线：`main` @ `30853e5`（工作区另有未实施提案 `panel-close-control`、`session-file-review`）
> 文档性质：**现状描述**，不是验收规范。本文说明「现在长什么样、能做什么、数据从哪来、路径怎么走」。
> **视觉风格不受本文约束**：颜色、字体、边框、卡片/扁平、密度、图标、页签命名与排列都可以重新设计。请把第 8 节当作「现状基线」而不是「设计要求」。

---

## 0. 给设计智能体的三句话

1. bench 是 Claude Code 的**进程内 mod**：一块常驻面板 + 输入框上方横条 + 三个斜杠命令，不是外部程序。
2. 功能核心是五件事：**本会话对话/用量、OpenSpec 变更进度、子代理花名册、prompt 收藏与设置、工作区分支与 diff**。
3. 数据与行为是契约；**视觉表现不是**。重新设计时优先保住入口、下钻路径、返回路径、只读边界与空态语义。

---

## 1. 背景

### 1.1 它是什么

Claude Code 的开发者工作台。一个 mod（进程内插件），把下面这些信息收在一处：

- 本会话每一轮对话、token、成本、额度、上下文占用、工具失败、MCP 调用；
- 工作区各仓库的 `openspec/changes/` 进度；
- 本会话启动的子代理与 teammates；
- 常用 prompt、提示音、打开文件的编辑器；
- 工作区各仓库的分支与未提交改动，以及可预览的 diff。

它不启动子进程去画界面，而是在 Claude Code 自己的绘制里加一块。因此在终端里与对话同屏（宽度足够时停靠在对话上方）。

### 1.2 为什么需要

- 终端回滚很难回答「刚才那轮用了什么工具、花了多少 token、为什么停下」。
- 同时开多个仓库时，「哪个变更做到哪、归档有没有做干净」散落在目录里。
- 子代理、teammates 在原生界面里基本是黑盒。
- 分支与 diff 需要逐个 `cd` 过去看。
- 评审、回归、提交的常用话术每次重复输入。

### 1.3 安装与启动

```bash
claude plugin marketplace add a513476726/claude-mod-bench
claude plugin install bench@dev-mods
/panel                      # 打开面板
claude --plugin-dir /path/to/claude-mod-bench   # 本地开发
```

插件清单：`.claude-plugin/plugin.json`（名称 `bench`，插件配置项 `editor` / `theme` / `surface`）。
挂载点：`hooks/hooks.json` 只挂 `./register.tsx`。

### 1.4 仓库结构（与本面板相关的部分）

```
.claude-plugin/plugin.json   清单与配置项
hooks/hooks.json             挂载点，只挂 register.tsx
hooks/register.tsx           事件注册、atom 状态、命令、AbovePrompt、刷新
hooks/panes.tsx              面板页面绘制、页签、轨道、详情、diff/文件页
hooks/items.ts               每个页签的行与详情内容、下钻树
hooks/conversation.ts        一轮对话与统计的纯逻辑
hooks/scan.ts                OpenSpec 与分支发现、扫描
hooks/files.ts               文件读取、外部编辑器、diff 读取
hooks/agents.ts              子代理花名册
hooks/failure.ts             失败归因与「可能在打转」
hooks/prompts.ts             prompt 收藏纯逻辑与文件格式
hooks/sounds.ts              提示音目录（6 类 × 4）、默认选择、分组与资产路径
hooks/meter.ts               成本/额度/上下文构成
hooks/report.ts              Markdown 会话报告
hooks/format.ts              宽度感知排版、K/M、时间
hooks/strings.ts             中英文案
hooks/ui.tsx                 共用构件（主题色映射、规则线、列、页脚、状态词表）
hooks/theme.ts               三套主题注册表、解析与回退、有效列宽与高度预算
types/index.d.ts             插件状态契约
sounds/                      24 个缓存 WAV（<音效id>.wav，由 scripts/gen_sounds.py 生成）
scripts/gen_sounds.py        确定性离线合成 24 个提示音（stdlib）
docs/UI-SPEC.md              当前多主题界面实现契约（引擎约束 + 三主题 + 允许偏差）
```

---

## 2. 运行形态与技术硬约束

这一节是引擎/运行环境带来的限制。它们不是审美偏好，重新设计也要满足；除此之外的表现层都是自由的。

### 2.1 绘制与模块

- 模块入口是 `hooks/register.tsx` 的 `register(on, options)`。
- **所有接收 `$` 的函数必须是模块顶层 `function` 声明**。嵌套定义会让引擎静态分析失败、模块加载不了。
- 绘制使用引擎解析出的 `Box` / `Text` / `Button` / `Code`：
  - `Button` 默认可带 `[ label ]` 边框、`variant="primary"`、`hotkey`；
  - `Button plain` 无边框，children 任意文本树，但 **children 只能包含字符串与 `Text`**，放 `Box`/fragment 会让整页绘制失败；
  - `Text` 支持 `color` / `backgroundColor` / `weight` / `dimColor` / `wrap` / `tabular`；
  - `Box` 内 `marginTop` 不生效。
- `focus` 是请求不是保证；`hotkey` 只在面板持焦点时生效。

### 2.2 宽度是技术问题，不是风格问题

- 中文占 2 格，任何补空格、算列宽都必须用 `cellsOf` / `padCells`，不能用字符串长度。
- East Asian Ambiguous 字符（`● ○ ★ ⚠ ▶ ▼ ■ ◆ ·` 等）在 CJK 终端可能占 2 格；emoji 在 kitty/tmux 下宽度不稳定；Nerd Font 图标无法探测。**这是列对齐风险，不是禁止新风格**。若新设计使用它们，必须自己保证宽度计算与降级。
- 页面内容宽度为 `bodyColumns`；列定义只能在一处，且只留一个弹性列（Fill）放在最后。
- 窄屏不是可选项：终端可能只有 24 / 40 / 56 / 64 / 80 列。

### 2.3 停靠与尺寸

- 引擎自动停靠下限实测 **110 列**。低于 110 列不会常驻停靠，但 `/panel` 仍能手动打开（40 列也能用）。
- 主屏模式（tmux / `NO_FLICKER=0`）不会自动 dock。
- 未停靠时插件写 `.bench-dock.txt` 到项目根，并在状态行说明原因。
- Pane 可视高度来自 `e.props.scroll.bodyRows`，不是 `e.props.bodyRows`。

### 2.4 状态与持久化

- 面板状态用 `atom({ plugin: 'bench', key, shape })`。`shape` 标签是版本：字段变化时必须递增，旧值会被拒绝并迁移。
- 当前主要 atom：`view`（导航状态，shape `view-9`）、`changes`、`scanState`、`decisions`（轮次）、`calls`、`sounds`（shape `sounds-3`）、`branches`、`ctx`、`meter`、`breakdown`、`editor`、`theme`、`agents`、`lang`、`agentMessages`、`prompts`、`diff`、`file`、`scrollInfo`。
- `view` 是唯一的导航状态：`{ tab, index, isDetail, fullSection, path, filter, isBranchOpen, pendingDelete, soundOpen, flash }`。

### 2.5 网络与副作用边界

- 无网络请求、无模型调用。
- 面板不启动子进程画 UI；分支读取直接读 `.git/HEAD` + `git status --porcelain`。
- 面板默认只读仓库。会写的东西只有：
  - prompt 收藏文件（全局 `~/.claude/bench-prompts.json`、项目 `<root>/.bench/prompts.json`）；
  - `/panel-export` 生成的 Markdown 报告；
  - 插件配置 `bench.editor`；
  - 未停靠时的 `.bench-dock.txt`。
- 不自动执行任何操作：不自动提交 prompt、不自动归档、不终止/重启代理、不改 `tasks.md`。

---

## 3. 信息架构与导航模型

### 3.1 三个界面表面

| 表面 | 位置 | 作用 |
|---|---|---|
| AbovePrompt 横条 | 输入框上方，常驻 | `面板` 按钮 + `待收尾 N` + `代理 N` + `CTX n%` |
| Pane 面板 | 对话上方（宽度足够时停靠） | 页签、列表、详情、下钻、分支轨道 |
| 斜杠命令 | 输入框 | `/panel`、`/panel-prompt-add`、`/panel-export` |

### 3.2 面板的三种页面形态（现状）

1. **列表页**：有页签、轨道、列表、页脚、分支轨道。
2. **安静详情页**：没有页签、轨道、分支轨道；完整标题 + 状态行 + 字段/正文 + 右上角 `← 返回`。
3. **安静全屏页**：输入/回答全文；从详情进入，`b` 先回详情再回列表。

> 第四个形态「审阅页（内容在上、文件列表在下）」只存在于 `session-file-review` 提案中，**尚未实现**，不是现状。

当前列表页骨架：

```
  会话      变更      代理      更多                            N 项
────────────────────────────────────────────────────────────────────
  [状态轨道 / 统计轨道 / 入口计数，1–2 行]
  [变更页另有：收尾计数 1 行 + 仓库/时间筛选 1 行]
────────────────────────────────────────────────────────────────────
▸ 行 1
  行 2
────────────────────────────────────────────────────────────────────
可见/总数 项 · 操作提示                                    1–5 页签
分支  * 根目录  main  +3 预览
      | 兄弟仓库 feature/x  +1 预览
```

### 3.3 导航状态

```ts
{
  tab: 'conversation' | 'spec' | 'agent' | 'more'
  index: number              // 列表当前行
  isDetail: boolean          // 是否打开某行的详情
  fullSection: 'input' | 'answer' | null   // 对话全文页 / diff「整个文件」
  path: string[]             // 下钻层级，每层一个 id
  filter: { repo, since, status }          // 变更页筛选
  isBranchOpen: boolean      // 分支轨道展开
  pendingDelete: string|null // prompt 删除二次确认
  flash: { text, token }|null // 页脚临时消息
}
```

- **默认落地页是「变更」（tab = `spec`）**。`/panel` 也重置到变更页。
- 任何换页（进详情、返回、切页签、切 diff/file）都回到页面顶部；筛选值保留。
- 切页签会清空 `isDetail`、`fullSection`、`path`、`diff`、`file`。
- `b` 与右上角 `← 返回` 等价：
  - 全文页 → 详情 → 列表；
  - 下钻层 → 上一层；
  - 列表详情 → 列表；
  - 最外层不显示返回；
  - diff 文件详情 → diff 文件列表；文件查看页 → 打开它的页面。
- `path` 页签内隔离；`diff` / `file` 是独立 atom，打开时覆盖在页签页之上。

### 3.4 键位与鼠标

| 操作 | 行为 |
|---|---|
| `1`–`4` | 切页签（面板持焦点时） |
| `b` | 返回上一层 |
| 点行 / 点按钮 | 进入详情、下钻、执行行内动作 |
| `↑↓`、PageUp/PageDown、滚轮 | 引擎滚动；插件不接管 |
| 点分支 `预览` | 打开该仓库 diff 列表 |
| 点 `查看全部` / `收起` | 展开/收起分支轨道 |

列表行的选中由 `index` 与点击决定；插件没有实现 `j/k` 或自定义上下键导航（diff 文件正文的滚动由引擎负责）。

---

## 4. 入口与命令

### 4.1 AbovePrompt 横条

位置：输入框上方，常驻。

```
[面板]  待收尾 2 · 代理 1 · CTX 62%
```

| 元素 | 内容 | 点击 |
|---|---|---|
| `面板` | 固定按钮 | 打开面板并聚焦，保留上次页签/行位置 |
| `待收尾 N` | 可归档未归档 + 已归档但任务未完成；0 省略 | 不可点 |
| `代理 N` | running / pending / waiting 的子代理数；0 省略 | 不可点 |
| `CTX n%` | 最近一次响应的上下文占用；<70% 普通，≥70% warning，≥90% error | 不可点 |

窄屏丢弃顺序：先丢 `代理`，再丢 `待收尾`，`CTX` 最后丢。

### 4.2 斜杠命令

| 命令 | 参数 | 行为 | 返回 |
|---|---|---|---|
| `/panel` | 无 | 打开面板并聚焦；重置到「变更」页、第一行、列表态 | `开发者工作台已打开。` |
| `/panel-prompt-add` | `[--project] <单行文本>` | 收藏 prompt；默认全局，`--project` 项目级；同作用域去重；不自动打开面板 | `已收藏[（项目）]：<首行>` / `已存在：<首行>` / 用法 / 保存失败 |
| `/panel-export` | 无 | 写 `bench-report-<YYYYMMDD-HHmm>.md` 到项目根；同名追加 `-2`、`-3` 不覆盖；无网络、无模型调用 | 文件路径 + 「含完整 prompt 与工具结果」提示；失败给原因 |

导出内容：摘要（轮数/模型/token/成本/CTX/工具）、轮次表、OpenSpec 变更、敏感信息提示。不做脱敏。

---

## 5. 逐页功能与分叉路径

这一节是「每个分叉路口」。所有 `path` 都是 `PaneState.path` 的当前值。

### 5.1 页签 1 · 会话（`conversation`）

列表：本会话每一轮一行，最新在上。

```
▸ 输入  06:13  把分支状态改成一仓一行
  提问  08:40  按轮次还是按消息逐条？
  异常  09:02  工具调用失败
```

行的标签：`输入` / `提问` / `续轮` / `异常`。失败覆盖原标签。行尾可带 `· 可能在打转` 提示。

#### 统计轨道（列表页顶部）

第一行：

| 元素 | 含义 | 点击后 |
|---|---|---|
| `会话 N 轮 · M 个模型` | 轮数、模型数、四项 token | `path = ['stats-models']`：按模型的用量明细（含合计） |
| `入 / 出 / 缓存读 / 缓存写` | token；K/M 向下取整 | 无 |
| `CTX n%` | 真实上下文窗口占比 | `path = ['ctx']`：上下文构成页 |
| `5h n% / 7d n%` | 订阅额度窗口；缺失就省略 | 无 |
| `$0.42` | 本会话成本；无账本显示 `$—` | 无 |

第二行：

| 元素 | 含义 | 点击后 |
|---|---|---|
| `工具 N 种 · M 次` | 不同工具名数、总调用次数 | `path = ['stats-tools']` → 工具分组 |
| `命令 N 次` | Bash 调用次数；<56 列隐藏 | `path = ['stats-commands']` → 每次 Bash 原文 |
| `失败 N 次` | 工具失败总数；0 或 <40 列隐藏 | `path = ['failures']` → 按工具归因 |
| `MCP N 次` | MCP 调用总数；0 也保留入口，任何宽度都保留 | `path = ['mcp']` → 服务器列表 |

#### 会话相关分叉树

```
会话列表
├─ 点一轮
│   └─ 轮次详情（安静页）
│       ├─ 「输入」折叠 → 输入全文页（fullSection='input'）
│       ├─ 「回答」折叠 → 回答全文页（fullSection='answer'）
│       └─ 工具行：Bash ×3 · Write ×4
│           └─ 点某工具 → path=['tool:<turnId>:<tool>']
│               └─ 点某次调用 → 调用详情（参数/结果/耗时/成功失败）
├─ 会话行 → path=['stats-models']（只读明细列表）
├─ CTX → path=['ctx'] 上下文构成页（刷新只重读，不压缩）
├─ 工具行 → path=['stats-tools']
│   └─ 点工具 → path=['stats-tools','all:<工具名>']
│       └─ 点调用 → 调用详情
├─ 命令行 → path=['stats-commands']
│   └─ 点调用 → 调用详情
├─ 失败行 → path=['failures']
│   └─ 点工具 → path=['failures','<工具名>']
│       └─ 点失败调用 → 调用详情
└─ MCP 行 → path=['mcp']
    └─ 点服务器 → path=['mcp','<server>']
        └─ 点调用 → path=['mcp','<server>','<callId>'] 调用详情
```

轮次详情字段：时间、类型、命令、附件、输入、回答、工具、用量（耗时/四项 token/模型/结束原因）。
输入折 6 行、回答折半屏；不超不折。工具与用量始终在同一屏内可见。

#### 数据口径（功能契约）

- 一轮的起点：`prompt.submit`（输入）、`AskUserQuestion`（提问）、`turn.start` 且无进行中轮（续轮）。
- 技能预置文本（`Base directory for this skill:`）不计。
- 子代理回合（`agentId` 非空）不进主对话。
- 一轮结束由 `turn.complete` 补：结束原因（回答/中断/拒绝/报错）、耗时、最终回答、token 与模型。
- 引擎漏发 `turn.complete` 时，该轮停在「进行中」，不伪造完成。
- 工具按名字聚合；`AskUserQuestion` 不计为工具；MCP 工具也计入工具计数。
- 每轮每工具保留最近 50 条调用；摘要 200 字、参数 2000 字、结果 400 字。

#### 失败归因

- 按工具聚合：次数降序，同次数按最近失败时间。
- 结果区分「失败」（报错）与「拒绝」（deny）。
- 「可能在打转」：同一归一化 Bash 命令连续 3 次，或同一工具+同一错误摘要连续 3 次；只提示，不中断、不重试。

#### 上下文构成页

- 数据：`$.session.usage({ breakdown: 'summary' })`，本地估算，不发 token-count 请求。
- 类别按 token 降序，末尾合计；`刷新` 只重读构成。
- 引擎不给 breakdown 时写「引擎未提供构成」，返回仍可用。

#### 已知缺口

- 按模型明细当前是只读列表；点行不会进入更有意义的下一层。
- 引擎漏 `turn.complete` 的轮次停留在「进行中」。

---

### 5.2 页签 2 · 变更（`spec`，默认落地页）

扫描工作区各仓库的 `openspec/changes/`，一行一条变更。

#### 列表页结构

```
  会话      变更      代理      更多                            14 项
────────────────────────────────────────────────────────────────────
 全部 14   进行 3   待办 2   异常 1   完成 7   无单 1
 进行 3 · 待收尾 2 · 异常 1 · 陈旧 1
 仓库 全部 · 时间 全部                                   [清除]
────────────────────────────────────────────────────────────────────
▸ 进行  38/40  00d  bench         detail-page-scroll-and-full-text
  待办   9/10   2d  bench         add-mcp-call-drilldown
```

#### 状态（功能语义）

| 状态 | 标签 | 条件 |
|---|---|---|
| 进行中 | `进行` | 有 tasks.md、未完成、未归档 |
| 待归档 | `待办` | 有 tasks.md、全部完成、未归档 |
| 归档异常 | `异常` | 已归档但 tasks.md 仍有未完成项 |
| 已归档 | `完成` | 已归档且任务全完成 |
| 无任务清单 | `无单` | 没有 tasks.md |

#### 筛选分叉

| 控件 | 行为 |
|---|---|
| 状态轨道 | 点状态 → 只看该状态；点 `全部` 清除；与仓库/时间叠加 |
| 仓库 | 每点一次循环：全部 → 仓库 A → 仓库 B → … → 全部 |
| 时间 | 每点一次循环：全部 → 今天 → 近 7 天 → 近 30 天 → 全部 |
| `清除` | 仓库与时间回到全部（仅在非全部时出现） |

收尾计数：`进行 / 待收尾 / 异常 / 陈旧`，跟随仓库与时间筛选，不受状态筛选影响；0 值省略。
- 待收尾 = 未归档且任务全完成；
- 异常 = 已归档且任务未完成；
- 陈旧 = 未归档、任务未完成、最后修改早于 7 天；
- 进行与陈旧可重叠。

#### 变更详情与「下一步」

```
变更列表
└─ 点一行 → 变更详情（安静页）
    ├─ 继续     → 预填 `/opsx:apply <change>` 到输入框（不提交）
    ├─ 归档     → 仅收尾就绪时出现；预填 `/opsx:archive <change>`（不归档）
    └─ 打开
        ├─ tasks.md      → 文件查看页
        ├─ proposal.md   → 文件查看页
        └─ specs（第一个 spec 文件） → 文件查看页
```

- 收尾就绪 = 有 tasks.md、任务总数 > 0、全部勾完、有 proposal.md、有 specs/。
- 未就绪显示「还差 N 项：…」。
- 已归档但未完成不显示归档动作；已归档且完成写「已归档。」。
- 文件不存在写「（无 …）」，不给坏入口。
- 输入框不可用（headless / 对话框）时页脚提示「输入框不可用」。

#### 数据来源

- 仓库发现与分支轨道共用 `discoverOf`：`cwd` 自身、工作区根、工作区下每个含 `.git` 或 `openspec/` 的子目录；不递归，无仓库名白名单。
- 工作区：从 `cwd` 上一级向上最多找 2 层，第一个「装着仓库的目录」即工作区。
- 进度：数 tasks.md 的 `- [x]` / `- [ ]`。
- 需求号：proposal.md 的 `需求号：`。
- 开发：git log 作者；未跟踪时取 `git config user.name`。
- 修改时间：变更目录下所有文件与一层子目录的最大 mtime。
- 读取失败不清空列表，保留上一次结果。

---

### 5.3 页签 3 · 代理（`agent`）

本会话的子代理与 teammates 花名册，只读。

```
▸ 运行  Explore    看依赖树        2m12s  工具 5
  运行  Plan       整理迁移步骤     1m03s  工具 2
  完成  Explore    写回归测试        8m40s  工具 7
```

- 状态：运行 / 等待 / 空闲 / 完成 / 失败 / 终止。
- 排序：运行 → 等待 → 空闲 → 完成/失败/终止；同组按开始时间倒序。
- 数据来源：`agent.spawn`、带 `agentId` 的 `turn.start` / `turn.complete` / `tool.call`；进入页签时用 `$.agent.list()` 对账，引擎已丢弃的条目保留到会话结束。
- 详情：类型、父代理、开始/结束、工具数、失败数、最后输出、对话摘录（`$.session.messages({ agentId })`，最后 40 行、每行 200 字）。
- 没有终止、重启、发消息入口；不 spawn 代理。

分叉：`代理列表 → 点一行 → 代理详情（安静页）`。无更深下钻。

---

### 5.4 页签 4 · 更多（`more`）

入口页三行，各自进入安静页：

```
更多
├─ prompt 收藏  → path=['prompts']
├─ 提示音       → path=['sounds']
├─ 编辑器       → path=['editor']
└─ 主题外观     → path=['theme']   （V05 / V09 / V08 + 自动/深色/浅色）
```

#### prompt 收藏

- 每行一条收藏：首行文本 + 作用域（全局/项目）+ 复制次数 `×N` + 发射次数 `发M` + `复制` + `删除`。
- **点行 = 预填全文到输入框，不提交**；输入框不可用时回退复制并提示。
- `复制` 只复制，复制次数 +1，不重排。
- `删除` → 本行变「确认删除？ 删除 取消」；确认才写文件。
- 排序：使用次数（复制+发射）降序；相同按新增时间倒序。发射/复制当下不重排，进入页面时重排。
- 存储：全局 `~/.claude/bench-prompts.json`、项目 `<root>/.bench/prompts.json`；`{ version: 2, prompts: [...] }`；读取合并两级，写入只写对应作用域；单级损坏不覆盖，保留另一级并提示。
- 添加只走 `/panel-prompt-add`；面板内没有输入框。
- 不支持编辑、不支持占位符替换、不设数量/长度上限、不同步。

#### 提示音

四行开关：`总开关 / 需要决策 / 任务完成 / 任务异常`。

- 点整行切换开关，立即生效。
- 事件行（后三行）行尾有 `▾ <当前音效名>`（<56 列只显示 `▾`）与 `▶ 试听`；总开关行只有 `▶ 试听`。
- 点 `▾` 在该行下方就地展开音效列表（6 类 × 4 = 24 个，按 `SOUND_FAMILIES` 顺序分组，当前项 accent + `>`）；同一时刻最多开一个，再点 `▾` 或离开页面收起。
- 点列表中的一项：写入 `sounds.picks[event]`、收起列表、当场试听（不受该事件自身开关限制，总开关仍门控）。
- `▶ 试听` 当场播放该行当前选中的音效；不受该项开关限制，但总开关关着时不出声；总开关行试听播「任务完成」当前选中的音效。
- 默认：决策 `chime-bright`（清脆叮）、完成 `bell-classic`（经典铃音）、异常 `retro-gameover`（游戏结束）；未知 id 回退默认。
- 文件：`sounds/<音效id>.wav`，共 24 个，随插件目录提供；目录与默认值在 `hooks/sounds.ts`（`SOUND_CATALOG` / `SOUND_FAMILIES` / `DEFAULT_PICKS`）。
- 触发：`AskUserQuestion` → 决策；一轮正常结束 → 完成；报错/中断/拒绝 → 异常。

#### 编辑器

- 列出 `bench.editor` 可选值：终端内 / vscode / cursor / idea / sublime / 系统默认。
- 当前项标记；点选调用 `$.config.set` 写回，成功后面板立即使用。
- 选「终端内」时，diff 文件只在面板内查看；其他值会在 diff 文件行尾出现 `打开` 按钮调起外部编辑器。
- 组织策略锁定时只读，失败在页脚说明。

#### 主题外观

- 三套主题：V05 · Lazygit 焦框（默认，`lazygit-focus`）、V09 · Gruvbox 复古护眼（`gruvbox-warm`）、V08 · Charm 柔彩编排（`charm-crush`）。
- 深浅极性：自动 / 深色 / 浅色，写回 `bench.surface`；自动在无信号时按深色。
- 点选即时重绘并写回 `bench.theme`；锁定/失败回滚到上一个有效主题，页脚说明。
- 主题只改颜色、外框、页签、状态样式；页签顺序、键位、下钻、只读与空态不变。
- 未知 ID / 旧值 / 损坏配置回退 V05，不白屏。

---

### 5.5 常驻分支轨道（所有列表页）

位于页脚之下，不占页签内容。

```
分支  * 根目录        main                                +3  预览
      | old_sales     develop_20_20261021084
      | sales-platform develop_20_20261012001             +1  预览
```

- 第一行 `分支`；根目录 `*`，兄弟仓库 `|`。
- 每个仓库一行：目录名、分支名、未提交改动数 `+N`（仅有改动时显示）、`预览`。
- 分支名超宽保留首尾；目录名中截断。
- 最多显示 3 行（<40 列 1 行）；超出显示「… 还有 N 个仓库」+ `查看全部`；展开后 `收起`。
- 数据：读 `.git/HEAD`（worktree/submodule 跟随 `gitdir:`）+ `git status --porcelain` 计数；detached HEAD 不显示该行。
- 刷新：面板打开期间每 5 秒；只刷分支，不重扫 OpenSpec；内容签名不变不写状态。

分叉树：

```
分支轨道
├─ 预览（脏仓库）
│   └─ diff 文件列表（安静页，标题=仓库名）
│       ├─ 点文件 → 文件 diff 详情
│       │   ├─ 变更      → 显示 git hunks
│       │   ├─ 整个文件  → 显示文件当前全文
│       │   └─ 打开（仅外部编辑器）→ 调起编辑器
│       └─ 返回 → 关闭 diff
└─ 查看全部 / 收起
```

- diff 文件行：路径 + `+N -N`；二进制写「二进制」；读不到写 `?`。
- 新文件按全文行数计，删 0 也写 `-0`；diff 超 60,000 字截断并写明原因。
- diff 文件详情可滚到最后一行；`← 返回` 固定视口右上角。

---

### 5.6 文件查看页（从变更详情或外部编辑器回退进入）

- 标题是完整路径（换行，不截断）；正文用 `Code` 渲染；`← 返回` 回到打开它的页面。
- 与 diff 文件详情的区别：文件查看页看的是整个文件；diff 文件详情在「变更 / 整个文件」之间切换。
- diff 里的 `打开` 按钮只在编辑器配置为外部程序时出现，调用外部编辑器；外部编辑器失败时只在状态行提示，不会回退到文件查看页。

---

## 6. 数据模型、刷新与上限

### 6.1 核心数据结构

| 结构 | 关键字段 | 来源 |
|---|---|---|
| `Turn` | id, kind(input/ask/continuation), at, text, command, attachments, isOpen, endReason, durationMs, answer, usage, tools | 对话事件 |
| `TurnTool` | name, count, fails, notes[最多 50] | `tool.call` |
| `ToolNote` | at, ms, isOk, isDenied, summary, detail, result | `tool.call` |
| `Call` | id, tool, server, name, at, ms, summary, detail, result, isOk | MCP 工具调用 |
| `AgentRow` | id, teammateId, type, description, parentId, status, startedAt, endedAt, toolCalls, toolFails, lastText | 代理事件 + `$.agent.list()` |
| `SpecChange` | name, repo, done, total, hasTasks, files, specFiles, mtime, isArchived, needNo, archivedOn, authors, open[] | 文件扫描 |
| `Branch` | name, folder, branch, changes | `.git/HEAD` + `git status` |
| `Meter` | usd?, rateLimits[{kind, percentUsed, resetsAt}] | `$.session.usage()` |
| `ContextFill` | tokens?, window | `session.measure` / usage |
| `Breakdown` | rows[{label,tokens,percent}], total, model? | usage breakdown summary |
| `Prompt` | id, text, copies, launches, scope, createdAt | prompt 文件 |
| `SoundSettings` | isOn, decision, done, error, picks[{decision, done, error} → 音效 id] | atom |
| editor | current, options, error? | 插件 config + 枚举 |
| `diff` / `file` | 仓库、文件组、全文、截断/二进制/不可读标记 | git diff / 文件读取 |

### 6.2 事件与刷新

| 时机 | 动作 |
|---|---|
| `session.start` | 注册命令；加载 prompt；读用量；迁移旧页签；重置编辑器；读 `LANG`；打开面板；初始刷新；启动轮询 |
| `session.measure` | 更新 CTX 与额度/成本 |
| `turn.start` | 开续轮；带 `agentId` 时更新代理行 |
| `turn.complete` | 关闭轮次、记录回答/耗时/原因；刷新分支与变更；播放提示音；更新用量；更新代理行 |
| `tool.call` | 记录工具调用、MCP 调用、代理工具计数；`AskUserQuestion` 开提问轮 |
| `prompt.submit` | 开输入轮 |
| `command.run` | `/panel`、`/panel-prompt-add`、`/panel-export` |
| 面板打开期间 | 每 5 秒刷新分支 + 每 5 秒刷新变更；面板不可见时不跑（空闲零成本） |
| `ui.scroll` | 记录内容总行数与页面 key，用于滚动提示 |
| `ui.press` | 返回、全文页、diff 文件页签、详情关闭等 |

- 只有内容签名变化时才写 atom；读失败保留上一次显示。
- 每次换页 `ui.scroll({ to: 'start' })` 回到顶部。

### 6.3 存储/展示上限（当前值）

| 对象 | 上限 |
|---|---|
| MCP 调用总数 | 600（丢最早） |
| 每轮每工具调用记录 | 50 |
| 工具摘要 / 参数 / 结果 | 200 / 2000 / 400 字符 |
| MCP 参数 / 结果 | 20,000 / 4,000 字符 |
| 文件 / diff 源文本 | 60,000 字符 |
| 代理对话摘录 | 最后 40 行，每行 200 字 |
| 详情正文 | 字符预算约 70,000 / 最多约 1,500 行 |

这些是运行时保护值，重新设计时可以调整，但要有替代的预算策略，避免长会话把面板拖死。

---

## 7. 代码落点（改哪里）

| 想改什么 | 落点 |
|---|---|
| 页签、页面骨架、轨道、详情、diff/文件页 | `hooks/panes.tsx` |
| 每页的行、详情内容、下钻树、状态词 | `hooks/items.ts` |
| 事件、atom、命令、AbovePrompt、刷新、动作接线 | `hooks/register.tsx` |
| 一轮对话、统计、结束原因 | `hooks/conversation.ts` |
| OpenSpec 扫描、仓库发现、工作区定位 | `hooks/scan.ts` |
| 分支、diff、文件、外部编辑器 | `hooks/files.ts` |
| 子代理花名册 | `hooks/agents.ts` |
| 失败归因、打转检测 | `hooks/failure.ts` |
| prompt 收藏 | `hooks/prompts.ts` |
| 成本/额度/CTX/构成 | `hooks/meter.ts` |
| 导出报告 | `hooks/report.ts` |
| 宽度排版、K/M、时间、折行 | `hooks/format.ts` |
| 中英文案 | `hooks/strings.ts` |
| 共用构件、状态词表、灰阶/间距 | `hooks/ui.tsx` |
| 状态契约 | `types/index.d.ts` |

约束：`register.tsx` 中接收 `$` 的函数必须是模块顶层 `function` 声明。

---

## 8. 当前视觉基线（可替换，不是设计要求）

以下是现状，供判断哪些是历史包袱。**新设计可以整体推翻。**

### 8.1 当前多主题基线

- 三套主题：V05 Lazygit 焦框（默认，直角框、翡翠绿）、V09 Gruvbox 复古护眼（无框、暖橙）、V08 Charm 柔彩编排（圆角框、柔紫、色块状态）。
- 主题只换颜色、外框、页签、状态样式与结构字符；页签顺序、`1–5` / `b`、六项下钻、只读边界与空态口径不变。
- 有框主题 ≥56 列画外框、<56 列剥框；无框主题只靠整宽规则线。
- 状态列统一 6 格：`[进行]`（V05/V09）或 ` 进行 ` 色块（V08）；窄屏缩为 1 字。
- 详情是安静页：无页签、无轨道、无分支、无外框；标题完整折行；右上角返回。
- 页签 5 个：`会话 / 改动 / 变更 / 代理 / 更多`，热键 `1–5`；未选中页签由引擎画 `[ 标签 ]` 以保留热键，选中页签用主题样式。
- 分支是页脚轨道，不是卡片。
- 当前文案主要为中文；`LANG=en*` 时页签、空态与新增主题页走英文。

### 8.2 明确可以自由设计的内容

- 主题、配色、明暗、对比度、状态色语义；
- 字体、字重、字号层级、是否使用强调/背景；
- 扁平 vs 卡片 vs 分栏 vs 其他布局范式；
- 页签名称、数量、顺序、图标（只要宽度正确）；
- 列宽、列顺序、信息密度、行的分组方式；
- 详情页的字段排布、标题位置、返回控件形态；
- 是否新增页面、抽屉、浮层、快捷键（注意引擎能力边界）；
- 状态词表、文案语气、空态表达。

### 8.3 建议保留的行为契约（不是视觉规范）

这些是功能语义，重新设计时最好保留，或明确给出替代方案：

1. **入口不丢**：`/panel`、AbovePrompt 的 `面板` 按钮、三个斜杠命令继续可用。
2. **路径可回**：每个详情/下钻都有可见且可点击的返回；`b` 可用。
3. **只读边界**：不自动提交、不自动归档、不终止代理、不改 `tasks.md`。
4. **真实数据**：成本缺失显示 `$—` 不显示 `$0.00`；额度缺失省略不写 0%；未完成轮次不伪造；扫描失败不清空列表。
5. **二级作用域**：prompt 全局/项目两级文件与去重语义。
6. **可恢复**：旧 `view` 值迁移到合法页面；坏绘制有错误页而不是白屏。
7. **刷新语义**：面板不可见时不轮询；每 5 秒的取舍与内容签名去抖。
8. **导出**：同名追加序号、不覆盖、含敏感信息提示。
9. **双语**：新增文案应同时提供中英文，或明确只支持中文。

### 8.4 当前规范文档怎么用

- `docs/UI-SPEC.md` 是当前**多主题**实现契约：§1 引擎约束、§2 骨架、§3 宽度/高度、§4 构件、§5 颜色、§6 字符、§7 窄屏、§12 允许偏差。
- 新增主题或改主题结构，落点是 `hooks/theme.ts`；页面不得出现 hex 或 `theme.id === ...` 分支。
- `.claude/skills/bench-ui` 已同步为多主题技能；与 UI-SPEC 冲突时以 UI-SPEC 与 `hooks/theme.ts` 为准。

---

## 9. 尚未实现 / 进行中的变更（设计时不要当成现状）

| 变更 | 状态 | 内容 |
|---|---|---|
| `detail-page-scroll-and-full-text` | 38/40 任务完成，未归档；代码已基本体现 | 返回随滚动常驻、滚动位置提示、详情标题/路径/全文不截断、展示层切片改为字符预算 |
| `panel-close-control` | 0 任务，仅提案 | 在列表页页签栏右端加更大的 `关闭` 控件，调用 `$.ui.close`；引擎自带关闭标记保留 |
| `session-file-review` | 0 任务，仅提案 | 新增第 5 页签 `改动`：只统计本会话写文件工具成功改过、且相对 HEAD 仍有 diff 的文件；内容在上、文件列表在下；每轮结束自动切页；只读，不做 accept/reject |

当前实际可用的顶层页签仍是 **4 个**（会话/变更/代理/更多）。设计新方案时，可以把这些提案视为「用户已经表达过的需求方向」，而不是已交付能力。

---

## 10. 给设计智能体的交接清单

### 10.1 先读什么

1. 本文第 3–6 节：信息架构、路径、数据语义、刷新。
2. `types/index.d.ts`：可用数据字段。
3. `hooks/panes.tsx` 的 `drawPane`：页面分支与绘制结构。
4. `hooks/items.ts` 的 `drillItemsOf`：下钻树。
5. `docs/UI-SPEC.md` §1（引擎约束）与 §3.3（高度预算）。
6. 真实运行：`/panel`，在 24 / 40 / 64 / 80 / ≥110 列下各看一遍。

### 10.2 设计前必须回答的问题

- 新的信息架构是否保留了三类页面（列表 / 详情 / 全文）？如果合并，返回路径怎么表达？
- 页签数量变化后，`1–N` 热键、页脚提示、AbovePrompt 是否同步？
- 新的状态表达是否仍能扫读「进行/待归档/归档异常/已归档/无任务」？
- 统计轨道上的 6 个下钻入口（模型、工具、命令、失败、MCP、CTX）在新的布局里放在哪？
- 变更详情的「下一步」是否仍明确「只预填、不执行」？
- prompt 的「点行发射 vs 复制 vs 删除」三种动作是否仍然可区分？
- 分支轨道在窄屏/低高度时怎么降级？
- 新增固定行后，列表可见行预算是否同步扣减？

### 10.3 建议保留的工程约束

- 所有宽度计算用显示宽度，不用字符串长度。
- 只有一个弹性列，且放在最后。
- `plain` Button 的 children 不要放 `Box`/fragment。
- 不在 Pane 内依赖 `marginTop`。
- 新状态字段要递增 atom `shape`。
- 事件处理函数接收 `$` 时写成模块顶层 `function`。
- 面板不可见时不轮询；刷新前比对内容签名。

### 10.4 交付前验证

```bash
npx -y -p typescript@5.6 tsc -p tsconfig.json   # 类型检查
claude plugin test .                            # 行为测试
claude plugin validate .                        # 引擎静态校验
```

`claude plugin validate` 只查语法与事件名，不查类型；`tsc` 不能省。

### 10.5 可视化导航总图

```mermaid
flowchart TD
  A[AbovePrompt 横条] -->|面板| P[面板]
  C[/panel] --> P
  P --> T1[会话]
  P --> T2[变更 · 默认]
  P --> T3[代理]
  P --> T4[更多]

  T1 --> C1[轮次详情]
  C1 --> C1a[输入全文]
  C1 --> C1b[回答全文]
  C1 --> C1c[该轮工具调用]
  C1c --> C1d[调用详情]
  T1 --> S1[按模型明细]
  T1 --> S2[CTX 构成]
  T1 --> S3[工具分组]
  S3 --> S3a[该工具调用]
  S3a --> C1d
  T1 --> S4[命令列表]
  S4 --> C1d
  T1 --> S5[失败归因]
  S5 --> S5a[该工具失败调用]
  S5a --> C1d
  T1 --> S6[MCP 服务器]
  S6 --> S6a[服务器调用]
  S6a --> S6b[调用详情]

  T2 --> D1[变更详情]
  D1 -->|继续/归档| F1[预填输入框]
  D1 -->|打开| F2[文件查看页]

  T3 --> A1[代理详情]

  T4 --> M1[prompt 收藏]
  T4 --> M2[提示音]
  T4 --> M3[编辑器]

  P --> BR[分支轨道]
  BR -->|预览| B1[diff 文件列表]
  B1 --> B2[diff 文件详情 / 整个文件]
  B2 -->|打开| E1[外部编辑器]

  M1 -->|点行| F3[预填输入框]
  M1 -->|复制| K1[剪贴板]
  M1 -->|删除| K2[二次确认]
```

---

## 11. 一句话总结

现状是一个「四页签 + 常驻分支轨道 + 输入框横条」的只读开发者工作台：会话页负责用量与下钻，变更页负责 OpenSpec 收尾，代理页负责花名册，更多页负责收藏与设置。**信息结构、下钻路径和数据语义是它的骨架；颜色、排版、卡片与否，都可以按新设计重做。**
