# Design

## Context

见 `proposal.md` 的 Why。当前面板是右栏单列流：4 个顶层页签（`hooks/panes.tsx` 的 `TABS`），列表页与安静页共用方向 D 骨架（`docs/UI-SPEC.md` §2）。diff 能力已经在 `hooks/files.ts` 的 `openDiff` / `diffGroupsOf` 与 `hooks/panes.tsx` 的 diff 页里，能按文件切 diff、显示 `+N -N`、切换「变更 / 整个文件」、处理二进制/读不到/新文件。

工具事件由 `hooks/register.tsx` 的 `on('tool.call')` 接收；`Edit` / `Write` / `MultiEdit` 的 `file_path`、`NotebookEdit` 的 `notebook_path` 都在事件参数里；子代理调用带 `agentId`。`turn.complete` 在主对话结束时带 `agentId === undefined`，是自动切页的落点。仓库发现与路径映射已在 `hooks/scan.ts` 的 `discoverOf` 与 `hooks/files.ts` 的 `rootOf`；编辑器打开已在 `editFile` / `editorOf`；剪贴板用 `$.ui.copy({ text, surface })`。

## Goals / Non-Goals

**Goals:**

- 用一个新页签回答“本次会话改了哪些文件、每个文件改了什么”。
- 内容区默认直接显示最近写入文件的 diff，底部文件列表可浏览全部文件。
- 数据口径、刷新、回合结束切页、窄屏退化在 `specs/session-file-review/spec.md` 定死，本设计只决定怎么实现。
- 复用现有 diff、编辑器、仓库发现与剪贴板能力，不重写解析器。

**Non-Goals:**

- 不统计 Bash 等非写文件工具造成的改动；不做会话前已有改动的归属。
- 不做 accept / reject / 还原 / 逐 hunk 操作。
- 不做左右分栏；不改变面板右栏定位。
- 不新增配置项；不改 `bench.editor` 的语义。

## Decisions

### D1. 数据源：写文件工具事件 + `git diff HEAD` 过滤

**选择**：在 `on('tool.call')` 里，工具成功返回后，把 `Edit` / `Write` / `MultiEdit` / `NotebookEdit`（`MultiEdit` 当前引擎类型未声明，但按字符串识别，遇到旧宿主也能记录）的路径写入新 atom `edits`；页面读取时用 `git diff --numstat HEAD` 过滤掉当前无 diff 的文件。

**理由**：这是唯一能给出“会话归属”的来源；`git diff` 负责内容与 `+N -N`，两者职责分开。直接列工作区未提交改动会把会话前的改动混进来，已被用户否掉。

**备选**：

- 只读 `git status` 全量：实现最省，但口径不对。
- 在会话开始/每轮开始快照 `git status` 再对比：能覆盖 Bash 改动，但需要处理“会话前已有改动 + 同一文件继续改”的归属，复杂度高；本迭代不做。

**路径解析**：用 `discoverOf` 的 `repos` 做**最长前缀匹配**（`path === repo.path` 或 `path.startsWith(repo.path + '/')`），得到仓库标签与相对路径；没有匹配则标「工作区外」。根仓库沿用 `openDiff` 的 `根目录` 标签。

**写入合并**：`mergeEdit(list, edit)` 按绝对路径去重；`at` 取最新，`count` 累加，`hasMain` / `hasSub` 记录来源；同一文件同时被主对话与子代理写入时，行上标「子」（主对话标记省略）。列表按 `at` 倒序。`edits` 上限 200 个路径，超出丢最旧。

### D2. 状态：`edits` 是事实，`review` 是派生缓存

**选择**：新增两个 atom：

- `edits: FileEdit[]`（shape `edits-1`）：本会话写文件工具的路径、最新时间、次数、来源。
- `review: ReviewStore`（shape `review-1`）：`files`（带仓库、相对路径、`+N -N`、来源、二进制/新文件标记）、`selectedPath`、`selected`（当前文件的 diff / 全文 / 标记）、`at`、`error`。

**理由**：`edits` 只增不读 git，写入成本低；`review` 是页面读的缓存，刷新时一次性算好，渲染不做 git。`selectedPath` 比 `view.index` 稳定：列表按时间重排后仍能找回同一个文件。

**`view.tab`**：`TabId` 增加 `'review'`；`view` 的字段不变，shape 保持 `view-8`，靠 `migrateView` 处理旧值。`TABS` 在 `会话` 之后插入 `改动`，热键顺延为 `1–5`。

### D3. 刷新：写文件工具后按仓库增量刷新，回合结束全量刷新

**选择**：`refreshReview($, { paths?: string[], readSelected?: boolean })`：

- 写文件工具成功后：刷新该文件所在**整个仓库**的 `numstat` 与未跟踪列表（不是只替换写入路径，否则同仓库其它行的 `+N -N` 会丢）；若它是当前选中文件，`readSelected = true`。
- 打开「改动」页、切换文件、回合结束：全量刷新；切换文件时只读新选中文件的 diff。
- 用一个模块级 generation 计数丢弃过期结果；同一时间只跑一轮，期间来的请求合并成一次“再跑一遍”。

**理由**：每次写入都全量读所有仓库会随仓库数增长；按写入路径增量刷新足够，且不会漏掉当前文件的更新。回合结束全量刷新兜底。

**读取方式**：

- 列表计数：每个仓库一次 `git diff --numstat HEAD -- <rels...>`；未跟踪文件用 `git ls-files --others --exclude-standard -- <rels...>` 识别，再用 `readTextOf` 数行（新文件 `+N -0`）。
- 选中文件：`git diff HEAD --unified=3 -- <rel>` 取 diff；未跟踪/新文件读全文；`readTextOf` 同时给出 `isBinary` / `isUnread` / `isTrimmed`。工作区外文件不跑 git，只读全文并标「不在仓库内，无法比较」。
- 路径参数一律用数组传给 `$.process.run`，不拼 shell；非 ASCII/空格路径沿用 `unquotePath`。

### D4. 页面结构：单页整页滚动 + 折叠展开 + 底部浮动窗口

**选择**：`ReviewPage` 是**单页，整页一个滚动条**（引擎滚动），不再有固定内容区和 5 行列表窗口。

**收起（默认）**：

```
页签 1
规则线 1
摘要行 1（本次会话 N 个文件 · 最近 HH:MM）
规则线 1
文件行 × N（仓库 +N -N 来源 路径；点击展开）
规则线 1
页脚 1（N 个文件 · 点行展开 · ↑↓ 滚动）
分支轨道 0–4
```

**展开（同时只一个）**：

```
页签 1
规则线 1
路径标题（完整折行）
读法切换 + 计数 + 打开 + 复制
规则线 1
完整 diff / 全文（Code，整页滚动，不裁剪）
规则线 1
页脚 1（文件 i/N · j/k 切换 + 收起 b）
[底部浮动窗口：改动 N 个 · j/k 切换 + 3–5 行文件行]
```

- 收起时不画浮动窗口；展开时浮动窗口绝对定位在视口底部：`top = offset + bodyRows − floatRows − 1 − frameRows`，`left = frame ? 1 : 0`，宽度 `innerCols`。
- 浮动窗口最多 5 行（`bodyRows < 16` 时 3 行），行内是 `仓库 +N -N 来源 路径`，当前文件用 `>` + accent + bold；点击 / `j` / `k` 切换；窗口用 `windowOf(index, total, floatRows)`。
- 浮动窗口覆盖内容底部，所以在页尾补 `floatRows + 1` 行空白，让完整 diff 的最后一行能滚到浮层上方。
- 无高度预算、无 `clipRowsOf` / `reviewBudgetOf`；60k 存储上限之外不截断。

**UI-SPEC 引用**：§2.4（审阅页）、§3.1、§3.2、§4.1、§4.4、§4.5、§4.6、§5、§6、§7、§8、§9、§11。

**文件列表列**：为满足“只有一个 Fill 且最后”，采用 `cur 2 / repo 14 / counts 10 / source 2 / name Fill`：

```
> bench      +12 -3  子  hooks/register.tsx
  bench       +8 -2      hooks/panes.tsx
```

- `<64` 列丢 `source`，`<48` 列丢 `repo`，路径尾截断；
- 选中行 `>`（`theme.glyphs.activeMarker`）accent + 路径 bold，不改背景；
- `+N` / `-N` 沿用 diff 页的 success / error 色（既有例外）；计数超过列宽时整对截断；
- 浮动窗口同列，但整行只用 muted/accent 两色，便于覆盖层阅读。

**展开头部**：

- 标题是完整路径，按 `innerCols` 折行（`wrapKeep`），accent + bold；
- 下一行：`变更 / 整个文件`（`<64` 列单键切换）+ `+N -N`（超过 12 格整对截断）+ `打开` + 复制（`<64` 列用「复制」）；
- `<40` 列路径与动作拆两行；
- 二进制 / 读不到 / 工作区外只写一句说明，仍保留「打开」。

### D5. 交互：点行展开、`j`/`k` 切换、回合结束落在列表

**选择**：

- 收起时点击一行：`selectReview` 读取该文件最新 diff，`navigate` 到展开页并回顶。
- 展开时点浮动窗口的另一行或 `j` / `k`：刷新该文件 diff 并回顶；点当前文件或 `b`（`收起` 按钮的 hotkey）收起。
- 展开同时只一个：切换即替换，不保留上一个。
- 回合结束：`refreshReview` 选中本轮最新文件，`view.tab = 'review'`、`isDetail = false`（列表），最新文件行高亮，**不自动展开**；本轮没有写入时保留原选中。
- 自动切页只对 `agentId === undefined` 的 `turn.complete` 生效；面板不可见时只写状态与清理。

### D6. 操作：只读 + 打开 / 复制

**选择**：

- 「打开」复用 `editFile($, repo, rel, editor, onFile)`；工作区外文件新增一个 `openPath` 分支（直接按绝对路径调 `editorCommand` / `readTextOf`），不改变现有 `editFile` 的调用方。
- 「复制路径」用 `$.ui.copy({ text, surface: press.surface })`；成功/失败走现有 `flash` 页脚提示（与 prompt 复制一致）。
- 不提供 accept / reject / 还原；不写工作区。

### D7. 文案与页签

**选择**：

- `TABS`：`会话 / 改动 / 变更 / 代理 / 更多`；英文 `Chat / Review / Changes / Agents / More`；短名同。
- `strings.ts` 增加 `review` 命名空间：页签、摘要、页脚、空态、二进制、读不到、工作区外、打开、复制路径、成功/失败提示。
- `tabKeys` 从 `1–4 页签` 改为 `1–5 页签`，`tabKeysShort` 改为 `1–5`。
- 旧 `view.tab` 迁移：`openspec → spec`、`mcp → conversation`（开 MCP 入口）、`sounds/other → more`；`review` 原样保留。

### D8. 模块边界与依赖方向

- 新 `hooks/review.ts`：纯逻辑，不碰 `$`。`WRITE_TOOLS`、`editPathOf`、`mergeEdit`、`reviewRowsOf`、`windowOf`、`latestSince`、`sourceTagOf`。
- `hooks/files.ts`：新增 `readCountsOf($, root, rels)`、`readOneDiffOf($, root, rel)`、`openPath($, full, editor, onFile)`；复用 `diffGroupsOf` / `readTextOf` / `editorCommand`。
- `hooks/panes.tsx`：`TABS` 增加 `review`；`ReviewPage`（列表/展开/浮动窗口）；`PaneData` 增加 `review`；`PaneActions` 增加 `toggleReviewFile` / `collapseReview` / `openReviewFile` / `copyReviewPath` / `refreshReview`。
- `hooks/items.ts`：`TabId` 增加 `'review'`（这是它的实际落点，不在 `types/index.d.ts`）。
- `hooks/register.tsx`：`edits` / `review` atom；`tool.call` 记录；`turn.complete` 切页；`ui.render` 传数据；actions 接线。所有接收 `$` 的新函数必须是模块顶层 `function`。
- `types/index.d.ts`：`FileEdit`、`ReviewFile`、`ReviewStore`；`TabId` 扩展；`PluginState` 增加 `edits` / `review`。
- 依赖方向保持：`format` ← `review` / `files` / `panes` ← `register`；`review.ts` 不 import `register.tsx`。

### D9. 测试与验证

- 纯逻辑测试 `hooks/review.test.tsx`：合并去重、排序、浮动窗口切片、来源标记、无 diff 过滤、工作区外标记。
- 事件/渲染测试：`tool.call` 写入后 `edits` 更新；`turn.complete` 自动切页与选中；`↑↓` 切换；空态；窄屏宽度不溢出。
- 更新现有测试：页签数量/宽度（`other.test.tsx` / `interaction.test.tsx`）、`strings.test.tsx` 的 `1–5`、`register.test.tsx` 的 view 迁移。
- 交付前三项验证：`npx -y -p typescript@5.6 tsc -p tsconfig.json` / `claude plugin test .` / `claude plugin validate .`。

## Risks / Trade-offs

- **Bash 改动漏统计** → 已在 Non-goals 明确；后续若要覆盖，用“轮次开始/结束 git 快照”另开变更。
- **每次写入多一次 git 读** → 只刷写入文件所在仓库的 `numstat`；选中文件才读 diff；用 generation 丢弃过期结果。
- **子代理 `agentId` 缺失时来源误判** → 记录 `hasSub`，缺失时按主对话处理；不阻塞。
- **列表重排后选中跳走** → 用 `selectedPath` 而非 `view.index` 作为稳定键，刷新后按路径找回。
- **内容区裁剪算错导致溢出** → 用现有 `rowsIn` 估算，按 `contentRows` 切；24/40/64/80 列与 `bodyRows < 16` 全部加测试。
- **5 个页签在 24/40 列溢出** → 更新 `tabRowCellsOf` 与窄屏规则；24 列用短名 + 无括号，40–55 列 plain，56 列起括号与热键。
- **`Code` 渲染大 diff 节点超限** → 先按行裁剪再交给 `Code`，末尾只留一行提示。
- **新文件/二进制/非 ASCII 路径** → 未跟踪用 `ls-files --others`；二进制用 `readTextOf` 的 NUL 检查；路径用 `unquotePath` 与数组参数。
- **自动切页打断阅读** → 用户已明确选择“每轮结束自动切”；只在主对话回合结束触发，不在每次工具调用触发。

## Migration Plan

1. 先加 `review.ts` 纯逻辑与测试，不动 UI。
2. 加 `edits` / `review` atom、`tool.call` 记录、`turn.complete` 切页；此时页面还没有，测试只验证状态。
3. 加 `TABS` 第 5 项、`ReviewPage`、文件列表与内容区；更新 `tabRowCellsOf`、`strings.ts`、`types/index.d.ts`。
4. 加「打开 / 复制路径」与工作区外分支；补窄屏与空态测试。
5. 更新 `docs/UI-SPEC.md`、`bench-ui`、`docs/features`、`docs/tests`；跑三项验证。
6. 回滚策略：新页签与 atom 可整体移除；旧 `view.tab` 值仍能迁移到现有页面，不破坏已有状态。

## Open Questions

无。列表列顺序、来源标记、工作区外文案、`NotebookEdit` 口径已在 D1/D4/D6 定下；若实施中发现引擎事件缺 `file_path`，按 `systematic-debugging` 停下列出实际事件字段，再决定是否补 `notebook_path` 分支。
