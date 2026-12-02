# Proposal

## Why

现在要回答“这次对话改了哪些文件、每个文件改了什么”，只能靠记忆、翻对话里的工具调用，或打开分支 diff 逐个找。分支 diff 是**工作区全量**，会把会话开始前就存在的改动和手动改动混进来；OpenSpec 变更页是**任务清单**，对话页是**轮次**，都不能直接回答“本次会话改了哪些文件”。

Cursor 的 Review / Changes 面板已经证明这个入口的价值：文件列表 + 当前文件 diff，会话结束后能快速扫一遍。bench 目前缺这一层**按会话归属**的文件级审阅入口。不改的话，每次任务结束都要在多处之间来回找，容易漏看，也拖慢收尾。

## What Changes

- 新增第 5 个顶层页签 `改动`，页签顺序为 `会话 / 改动 / 变更 / 代理 / 更多`，热键 `1–5`；页签右侧显示本次会话改动文件数。
- 数据口径：只统计本会话中 `Edit` / `Write` / `MultiEdit` / `NotebookEdit` 等**写文件工具**成功调用过、且当前相对 HEAD 仍有 diff 的文件；同一文件多次写入合并为一行，按最近写入时间倒序；子代理写入计入并标出来源；工作区外文件标「工作区外」仍可打开。
- 页面结构：单页、整页一个滚动条。默认全部收起，列出全部改动文件（仓库、`+N -N`、来源、路径）；点击一行展开该文件的**完整 diff**（可切「整个文件」），同时只展开一个，再点或 `b` 收起。展开时其他文件浮在视口底部 3–5 行窗口，`j`/`k` 或点击直接切换。
- 超长内容：完整 diff 交给 `Code`，由引擎滚动看全；只有 60k 字符的存储上限会截断并保留「打开」。
- 刷新：写文件工具成功后立即更新列表与计数；打开页面或切换文件时读取该文件最新 diff；每轮结束再刷新一次。
- 切页：每轮结束自动切到「改动」页的**文件列表**，高亮本轮最近写入的文件，不自动展开；本轮没有写入时保留原选中；面板不可见时只更新数据，下次打开落在「改动」页。
- 只读：不提供 accept / reject / 还原 / 逐 hunk 操作；提供「打开」与「复制路径」。
- 窄屏：文件行按 `来源 → 仓库 → 路径尾截断` 丢列；展开头部 `<40` 列拆两行；底部浮动窗口保留 3–5 行；任何宽度不得横向溢出。

## Capabilities

### New Capabilities

- `session-file-review`: 会话改动审阅页的行为契约，覆盖数据口径、页面结构、刷新、回合结束切页、窄屏、空态与只读操作。

### Modified Capabilities

- `panel-layout`: 顶层页签从 4 个扩展为 5 个（`会话 / 改动 / 变更 / 代理 / 更多`，热键 `1–5`），并新增「内容在上、文件列表在下」的审阅页骨架与高度预算。

## Non-goals

- 不统计 `Bash` / `sed -i` / `mv` / `npm install` 等非写文件工具造成的改动。
- 不统计会话开始前已存在的未提交改动，也不统计会话外的文件改动。
- 不保留已回退、已提交后无 diff 的文件行；不做跨提交/跨会话历史。
- 不做 Cursor 式的 accept / reject、逐 hunk 操作、Checkpoint 恢复。
- 不替换现有分支 diff 预览、OpenSpec 变更页或对话页。
- 不改变面板的右栏定位，不做左右分栏。
- 不新增编辑器配置；不自动提交、不自动暂存、不写工作区。

## Impact

- 代码：`hooks/register.tsx`（写文件工具记录、回合结束切页、审阅页数据与动作接线）、`hooks/panes.tsx`（第 5 页签、审阅页骨架、文件列表与内容区）、`hooks/review.ts`（审阅页行/排序/窗口切片/裁剪）、`hooks/files.ts`（按文件读取 diff / 新文件 / 工作区外路径）、`hooks/strings.ts`（双语）、`hooks/items.ts`（`TabId` 增加 `'review'`）、`hooks/ui.tsx`（如需新增共用构件）。
- 状态：新增 `edits` / `review` 相关 atom，shape 递增；`view.tab` 扩展 `'review'`；`TABS` 增加一项；`strings.ts` 增加 `review` 文案与 `1–5`。
- 测试：新增 `hooks/review.test.tsx`（数据口径、排序、窗口切片、空态、窄屏、切页），并更新 `hooks/strings.test.tsx`、`hooks/other.test.tsx` / `hooks/interaction.test.tsx` 的页签与宽度断言。
- 文档：`docs/UI-SPEC.md`（§2.1、§3.3、§4.1、§7、§8、§9、§11）、`.claude/skills/bench-ui/SKILL.md`、`docs/features/README.md`、`docs/tests/README.md`、`docs/tests/ui/README.md`。
- 兼容性：复用 `openDiff` / `diffGroupsOf` / `Code` / `editFile` / `discoverOf` / `rootOf` / `$.ui.copy`；无新增配置项；旧 `view.tab` 值恢复后仍落到合法页面。
