# Tasks

## 1. 基线与规划

- [x] 1.1 先跑三项验证 `npx -y -p typescript@5.6 tsc -p tsconfig.json` / `claude plugin test .` / `claude plugin validate .`，确认基线全绿并记录实际输出
- [x] 1.2 跑 `npx -y openspec validate session-file-review --strict`，确认规划有效

## 2. UI 设计前置门（强制）

- [x] 2.1 调用 `frontend-design:frontend-design`，按「brainstorm → critique → plan」产出终端适配的「改动」页设计计划（最终结构：单页整页滚动、点行展开完整 diff、底部浮动文件窗口、窄屏退化）
- [x] 2.2 对照 `docs/UI-SPEC.md` §2.1 / §3.1–§3.4 / §4.1 / §4.4 / §4.5 / §4.6 / §4.10 / §5 / §6 / §7 / §8 / §9 / §11 与 `.claude/skills/bench-ui/SKILL.md`，列出本次区域的规范缺口
- [x] 2.3 把规范补丁写入 `docs/UI-SPEC.md`（新增「审阅页」骨架、第 5 页签与 `1–5`、整页滚动/展开、窄屏、交互、验收、代码映射），并同步 `.claude/skills/bench-ui/SKILL.md`；缺口未补齐前不得进入 UI 编码
- [x] 2.4 产出可验收 checklist：全部文件可滚到、点行展开完整 diff、浮动窗口 j/k/点击切换、回合结束落列表、24/40/64/80 列不溢出

## 3. 纯逻辑（先写失败测试）

- [x] 3.1 新增 `hooks/review.ts`：`WRITE_TOOLS`、`editPathOf`、`mergeEdit`、`latestSince`、`sourceTagOf`；先在 `hooks/review.test.tsx` 写失败测试（同一路径合并、子代理来源、最新时间、`NotebookEdit` 的 `notebook_path`），再实现转绿
- [x] 3.2 在 `hooks/review.ts` 增加 `reviewRowsOf`：过滤无 diff、工作区外标记、按最近写入倒序；先在 `hooks/review.test.tsx` 写失败测试（有/无 diff、主/子、工作区外），再实现转绿
- [x] 3.3 在 `hooks/review.ts` 增加 `windowOf`：浮动窗口按选中行滚动（3–5 行）；先在 `hooks/review.test.tsx` 写失败测试（10 个文件 index 0/5/9），再实现转绿

## 4. 数据读取

- [x] 4.1 在 `hooks/files.ts` 增加 `readCountsOf($, root, rels)`：`git diff --numstat HEAD` + 未跟踪文件计数；先在 `hooks/review.test.tsx` 写失败测试（修改/新增/二进制/读不到），再实现转绿
- [x] 4.2 在 `hooks/files.ts` 增加 `readOneDiffOf($, root, rel)`：单文件 diff、新文件全文、二进制/读不到标记；先在 `hooks/review.test.tsx` 写失败测试，再实现转绿
- [x] 4.3 在 `hooks/files.ts` 增加工作区外 `openPath` 分支：按绝对路径走 `editorCommand` / `readTextOf`；「终端内」把全文交给 `file` atom（面板文件页），其它编辑器启动命令；先在 `hooks/review.test.tsx` 写失败测试（工作区外可打开、diff 文案），再实现转绿

## 5. 状态与事件

- [x] 5.1 在 `hooks/items.ts` 给 `TabId` 增加 `'review'`；在 `types/index.d.ts` 增加 `FileEdit` / `ReviewFile` / `ReviewRead` / `ReviewStore`，并在 `PluginState` 增加 `edits` / `review`；在 `hooks/register.tsx` 新增 atom `edits`（shape `edits-1`）与 `review`（shape `review-1`），同步 types 并递增 shape；先在 `hooks/register.test.tsx` 写失败测试（默认空、shape 名），再实现转绿
- [x] 5.2 在 `hooks/register.tsx` 的 `on('tool.call')` 记录写文件工具：仅成功、`file_path` / `notebook_path`、主/子来源；先在 `hooks/register.test.tsx` 写失败测试（成功/失败/子代理/非写工具），再实现转绿
- [x] 5.3 在 `hooks/register.tsx` 增加 `refreshReview`：按写入路径定位仓库后刷新**整个仓库**的 numstat 与未跟踪列表（保留其它行的计数）、打开/回合结束全量、generation 在 update 回调内丢弃过期结果；先在 `hooks/register.test.tsx` 写失败测试（写入后列表更新、回退后行消失），再实现转绿
- [x] 5.4 在 `hooks/register.tsx` 的 `turn.complete` 增加自动切页：主对话限定、本轮最新文件、无写入保留选中、面板不可见只写状态；先在 `hooks/register.test.tsx` 写失败测试（有/无写入、子代理不触发），再实现转绿
- [x] 5.5 在 `hooks/panes.tsx` 的 `migrateView` 增加 `review` 原样保留（旧值迁移不变）；`TABS` 的第 5 项放到 6.1 一起加，避免 strings 未就绪时 TS 报错；先在 `hooks/interaction.test.tsx` 写失败测试，再实现转绿

## 6. UI

- [x] 6.1 在 `hooks/panes.tsx` 的 `TABS` 插入第 2 项 `改动`，更新 `tabRowCellsOf` 与页脚 `1–5 页签`；先在 `hooks/other.test.tsx` 写失败测试（5 个页签、24/40/56/80 列宽度不溢出），再实现转绿
- [x] 6.2 在 `hooks/strings.ts` 增加 `review` 命名空间与 `1–5` 文案；先在 `hooks/strings.test.tsx` 写失败测试（中文/英文、英文表不含中文），再实现转绿
- [x] 6.3 在 `hooks/panes.tsx` 增加 `ReviewPage` 的收起态：页签、摘要行、**全部文件行**（整页滚动，无 5 行窗口）、页脚、分支轨道；先在 `hooks/interaction.test.tsx` 写失败测试（空态、全部行可达、最近文件高亮），再实现转绿
- [x] 6.4 在 `hooks/panes.tsx` 增加文件行与展开态：`cur / repo / counts / source / name Fill`、点行展开完整 diff（同时只一个）、再点或 `b` 收起、`j` / `k` 单字母 hotkey；先在 `hooks/interaction.test.tsx` 写失败测试（10 个文件、40 列丢列、展开/收起、j/k 切换），再实现转绿
- [x] 6.5 在 `hooks/panes.tsx` 增加展开头部与正文：完整路径折行、`变更 / 整个文件`、`+N -N`、打开/复制、完整 diff 交给 `Code`（不按屏幕裁剪）、二进制/读不到/工作区外文案；先在 `hooks/interaction.test.tsx` 写失败测试，再实现转绿
- [x] 6.6 在 `hooks/panes.tsx` 与 `hooks/register.tsx` 接线动作：`toggleReviewFile` / `collapseReview` / `openReviewFile` / `copyReviewPath` / `refreshReview`；展开与切换时读取当前文件；先在 `hooks/interaction.test.tsx` 写失败测试（点击展开、打开走 `editFile`、复制走 `$.ui.copy`），再实现转绿
- [x] 6.7 在 `hooks/panes.tsx` 增加底部浮动窗口与窄屏：3–5 行（`bodyRows < 16` 时 3 行）、绝对定位视口底部、点击/j/k 切换、页尾留白；`<64` 丢来源、`<48` 丢仓库、`<40` 头部两行；先在 `hooks/interaction.test.tsx` 写失败测试（24/40/64/80 列、`bodyRows < 16`），再实现转绿

## 7. 文档回归

- [x] 7.1 更新 `docs/features/README.md` 时间线与按页签表：新增「改动」页签与一句话说明
- [x] 7.2 新增/更新 `docs/features/review/README.md`（或项目既有页签文档结构）说明数据口径、页面结构、刷新与只读操作
- [x] 7.3 更新 `docs/tests/README.md` 时间线与计数、`docs/tests/ui/README.md` 构件测试表：第 5 页签、窗口滚动、窄屏、空态
- [x] 7.4 更新 `README.md` 的页签表、目录与开发说明：5 个页签、`1–5`、新增 `hooks/review.ts` 与 `hooks/review.test.tsx`
- [x] 7.5 最终核对 `docs/UI-SPEC.md` 与 `bench-ui`：第 5 页签、审阅页骨架、窄屏、验收清单、代码映射与实现一致

## 8. 三项验证

- [x] 8.1 三项验证：`npx -y -p typescript@5.6 tsc -p tsconfig.json` / `claude plugin test .` / `claude plugin validate .`，贴出实际输出并全绿

## 实施记录（2026-12-02）

**实施前基线**：`tsc` 0 错误；`claude plugin test .` 236 pass / 0 fail；`openspec validate session-file-review --strict` valid；`claude plugin validate .` 通过（保留既有 icon 警告）。

**设计前置门**：架构评审（模块边界、事件、状态、测试落点）与 UI 设计评审（`frontend-design` brainstorm → critique → plan）并行只读完成；补齐 `docs/UI-SPEC.md` §0 / §2.1 / §2.4 / §3.3 / §3.4 / §4.1 / §4.5 / §7 / §8 / §9 / §11 与 `.claude/skills/bench-ui/SKILL.md`，再进入 UI 编码。

**计划修正（评审发现，已同步 proposal / design / spec / tasks）**：

1. `↑↓` 在 Pane 内归引擎滚动，插件无法接管；键盘换文件改为 `j` / `k` 单字母热键 + 点击（文案与 spec 同步）。
2. 审阅页高度预算 = 页签 1 + 规则线 4 + 摘要 1 + 页脚 1 + `frameRows` = `7 + frameRows`；列表的「… 还有 N」占列表自身一行。
3. 自动切页同时清 `diff` / `file` / `path` / `isDetail` / `fullSection`；面板不可见时同样清理，下次打开才真正落在改动页。
4. 写文件后的刷新改为按仓库全量重读 numstat 与未跟踪列表，避免同仓库其它行的 `+N -N` 丢失。
5. `TabId` 实际定义在 `hooks/items.ts`；`MultiEdit` 当前引擎类型未声明，按字符串识别。
6. 页签宽度分级：`<48` 短名相邻无空格、`48–63` plain 主题标签、`≥64` 引擎括号 + 热键。

**实施结果**：

- 新增 `hooks/review.ts`、`hooks/review.test.tsx`、`hooks/review-page.test.tsx`、`docs/features/review/README.md`、`docs/tests/review/README.md`。
- 改动 `hooks/files.ts`、`hooks/register.tsx`、`hooks/panes.tsx`、`hooks/strings.ts`、`hooks/items.ts`、`types/index.d.ts`，以及相关测试与文档索引。
- 三项验证：`tsc` 0 错误；`claude plugin test .` **264 pass / 0 fail**；`claude plugin validate .` 通过（保留既有 icon 警告）。
- 未执行：`openspec archive`（等用户验收后归档）；未 commit / push。

**独立评审处置（代码评审 + UI 复审）**：

- 宽屏内容头补回当前文件路径（`≥40` 列路径 Fill + 尾截断），`<40` 两行头；`j`/`k` 放在摘要行，摘要被压缩时移到页脚，保证所有文件可达。
- 高度预算增加 `compact`（去摘要与其规则）与 `bare`（只留页签/内容/页脚）两级；分支轨道整段隐藏，不做部分裁剪。
- 复制成功/失败、读取失败、「工作区外」「… 还有 N」全部走 `strings.review`，英文环境不再出现本页中文；补英文渲染测试。
- `/panel` 重开与 `session.start` 落在改动页时先刷新；删除未使用的 `readSelected`。
- `refreshReview` 串行化并合并突发写入的后续刷新；`Code` 用 `wrap: 'truncate-end'`，长行按行预算裁剪；列表计数超宽时整对截断；窄屏页脚保留 `1–5` 键位。
- 补测试：子代理回合不切页、工作区外「打开」、英文渲染、24/40 列路径与动作、`j`/`k` 的 `hotkey` 声明。

**用户验收后改版（2026-12-02，第二轮）**：

用户实测发现「内容区固定高度 + 5 行列表窗口」看不全、列表不能滚动，选定新结构并已实现：

- 单页整页滚动；默认全部收起，列出全部文件；点击一行展开该文件的**完整 diff**（不按屏幕裁剪），同时只展开一个；再点或 `b` 收起。
- 展开时视口底部浮出 3–5 行文件窗口（`bodyRows < 16` 时 3 行），当前文件 `>` 标记，点击或 `j`/`k` 直接切换；页尾留白保证最后一行能滚出。
- 每轮结束落在文件列表并高亮本轮最新文件，不自动展开。
- 删除 `reviewBudgetOf` / `clipRowsOf` / `listWindowOf` 与固定高度预算；`windowOf` 只服务浮动窗口。
- 修复摘要行/路径头换行、计数不封顶、窄屏页脚丢键位；复制/异常文案继续走 `strings.review`。
- 三项验证：`tsc` 0 错误；`claude plugin test .` **267 pass / 0 fail**；`claude plugin validate .` 通过。

**滚动提示修复（用户验收）**：原 `hintOf` 显示视口顶部行，滚到底部只到 `M−rows+1`。抽出 `lineWindowOf(offset, bodyRows, total)` 到 `hooks/format.ts`，所有页面统一用它；提示显示视口**最后一行**，滚到底部即 `M/M`。审阅页把标题占用的 `lead` 行作为负偏移传入，得到准确的 diff 行号。
