# session-file-review Specification

## Purpose
让每次会话结束后能在一个页签里回看本次会话改过哪些文件、每个文件改了什么；列表默认收起，点一行展开该文件的完整 diff，底部浮窗可快速切换。

## Requirements

### Requirement: 改动文件的数据口径

「改动」页 SHALL 只列出本会话中写文件工具成功调用过、且当前相对 HEAD 仍有 diff 的文件。

- 写文件工具 SHALL 包含 `Edit`、`Write`、`MultiEdit`、`NotebookEdit`；
- 同一文件被多次写入时 SHALL 合并为一行，按最近写入时间倒序；
- 子代理（subagent / teammate）的写入 SHALL 计入，并在行上标出来源；主对话写入 MAY 省略来源；
- 已回退、或已提交后相对 HEAD 无 diff 的文件 MUST NOT 显示；
- 不在任何仓库内的文件 SHALL 仍列出并标「工作区外」，仍可打开，diff 区写「不在仓库内，无法比较」；
- `Bash` / `sed -i` / `mv` / `npm install` 等非写文件工具造成的改动 MUST NOT 计入。

#### Scenario: 同一文件多次写入

- **WHEN** 本会话对 `hooks/register.tsx` 连续执行两次 `Edit`，且该文件相对 HEAD 仍有 diff
- **THEN** 「改动」页只显示一行 `hooks/register.tsx`
- **AND** 该行排在其他更早写入的文件之前

#### Scenario: 子代理写入

- **WHEN** 一个子代理在本会话中成功写入 `hooks/scan.ts`
- **THEN** 该文件出现在「改动」页
- **AND** 行上标出来源为子代理

#### Scenario: 已回退或已提交

- **WHEN** 本会话写入过 `a.ts`，但随后把它改回 HEAD 的内容
- **THEN** 「改动」页不显示 `a.ts`

#### Scenario: 工作区外文件

- **WHEN** 本会话写入了工作区仓库之外的 `~/.claude/notes.md`
- **THEN** 该文件仍出现在「改动」页并标「工作区外」
- **AND** 内容区写「不在仓库内，无法比较」，仍可「打开」

### Requirement: 审阅页结构

「改动」页 SHALL 是单页、整页一个滚动条的列表页，MUST NOT 使用左右分栏或卡片。

- 默认 SHALL 全部收起：页签 → 规则线 → 摘要行 → 规则线 → 全部文件行 → 规则线 → 页脚 → 分支轨道；
- 文件行 SHALL 显示 `仓库 +N -N 来源 相对路径`（选中标记在最左）；最近写入行用主题 activeMarker（三主题均为 `>`）与路径加粗，MUST NOT 改背景；
- 点击一行 SHALL 展开该文件的完整 diff（可切「整个文件」）；展开内容接在页内并随整页滚动；同时只展开一个，再点或 `b` 收起；
- 展开页 SHALL 显示完整路径（折行）、`+N -N`、`变更 / 整个文件`、`打开` 与复制路径；正文 MUST NOT 按屏幕高度裁剪（60k 存储上限除外）；
- 展开时 SHALL 在视口底部浮出 3–5 行文件窗口，列出改动文件，当前文件用 `>` 标记；点击或 `j`/`k` SHALL 切换展开文件；
- 页面宽度 MUST 等于 `bodyColumns`，MUST NOT 横向溢出。

#### Scenario: 打开改动页

- **WHEN** 用户点「改动」页签
- **THEN** 页面列出全部改动文件，最近写入的行带 `>` 且路径加粗
- **AND** 不自动展开任何文件

#### Scenario: 展开一个文件

- **WHEN** 用户点击列表中的 `hooks/panes.tsx`
- **THEN** 该行下方展开完整 diff，视口底部浮出其他文件窗口
- **AND** 再点该行或按 `b` 收起回列表

#### Scenario: 切换读法

- **WHEN** 用户在展开页点「整个文件」
- **THEN** 正文改为显示当前文件全文
- **AND** 再点「变更」回到 diff

### Requirement: 默认选中、排序与展开

文件列表 SHALL 按最近写入时间倒序；进入页面时全部收起，最近写入文件高亮。

- 点击一行 SHALL 展开该文件，并收起之前展开的文件（同时只展开一个）；
- 展开时 `j` / `k` SHALL 切到上/下一个文件，点击底部浮动窗口的行同样；所有文件 MUST 可达；
- 点当前展开文件或按 `b` SHALL 收起回列表；
- 浮动窗口 SHALL 最多 5 行（`bodyRows < 16` 时 3 行），随选中滚动；
- 文件行不再有固定 5 行窗口和「… 还有 N」；整页滚动查看全部文件。

#### Scenario: 十个文件

- **WHEN** 本次会话改动了 10 个文件
- **THEN** 列表里 10 行全部可达（整页滚动）
- **AND** 展开第 3 个后，`j`/`k` 与底部窗口都能切换到其余文件

#### Scenario: 点击文件行

- **WHEN** 用户点击列表中的第 3 个文件
- **THEN** 该文件展开为完整 diff
- **AND** 该行显示 `>` 且路径加粗

### Requirement: 刷新时机

「改动」页 SHALL 在写文件工具成功后、打开页面时、切换文件时与每轮结束时刷新。

- 写文件工具成功后 SHALL 立即更新文件列表与文件数；
- 若写入的是当前选中文件，内容区 SHALL 同步刷新；
- 打开「改动」页或切换文件时 SHALL 读取该文件的最新 diff；
- 每轮结束 SHALL 再刷新一次列表与当前文件内容。

#### Scenario: 会话进行中写入

- **WHEN** 用户在「改动」页停留时，模型成功写入一个新文件
- **THEN** 新文件立即出现在列表顶部
- **AND** 文件数同步加一

#### Scenario: 切换文件读取最新内容

- **WHEN** 用户从文件 A 切到文件 B
- **THEN** 内容区读取并显示文件 B 的最新 diff

### Requirement: 回合结束自动切页

主对话每轮结束时，面板 SHALL 自动切到「改动」页，并选中本轮最近写入的文件。

- 本轮没有写入文件时 SHALL 保留当前选中；
- 面板不可见时 MUST NOT 强制切页，只更新数据；下次打开面板 SHALL 落在「改动」页；
- 子代理的 `turn.complete` MUST NOT 触发切页。

#### Scenario: 本轮有写入

- **WHEN** 主对话一轮结束，且本轮写入了 `hooks/panes.tsx`
- **THEN** 面板切到「改动」页的文件列表
- **AND** `hooks/panes.tsx` 行被高亮，但不自动展开

#### Scenario: 本轮没有写入

- **WHEN** 主对话一轮结束，但本轮没有写文件工具调用
- **THEN** 面板仍切到「改动」页
- **AND** 保留之前的选中文件

#### Scenario: 面板不可见

- **WHEN** 一轮结束而面板未显示
- **THEN** 不弹出或强制切页
- **AND** 下次打开面板时落在「改动」页

### Requirement: 只读操作

「改动」页 SHALL 只读，MUST NOT 提供 accept / reject / 还原 / 逐 hunk 操作。

- 当前文件 SHALL 提供「打开」：使用 `bench.editor` 配置的编辑器；配置为「终端内」时走面板文件页；
- 当前文件 SHALL 提供「复制路径」，成功或失败在页脚短暂提示；
- MUST NOT 自动提交、自动暂存或写工作区。

#### Scenario: 打开文件

- **WHEN** 用户点「打开」
- **THEN** 当前文件在配置的编辑器中打开
- **AND** 面板不修改文件内容

#### Scenario: 复制路径

- **WHEN** 用户点「复制路径」
- **THEN** 当前文件路径进入剪贴板
- **AND** 页脚提示成功或失败原因

### Requirement: 空态与异常态

「改动」页 SHALL 在无数据与读不到内容时给出可理解的说明，不画伪造行。

- 本会话没有改动文件时 SHALL 显示「本会话还没有改动文件。」；
- 二进制文件 SHALL 显示「二进制文件」；
- 读不到的文件 SHALL 显示「读不到这个文件」；
- 以上异常态 SHALL 仍保留「打开」入口；
- 空态文案 MUST 完整换行，不静默截断。

#### Scenario: 空态

- **WHEN** 本会话还没有任何写文件工具调用
- **THEN** 页面显示「本会话还没有改动文件。」
- **AND** 不显示文件行

#### Scenario: 二进制文件

- **WHEN** 当前文件含 NUL 字节
- **THEN** 内容区显示「二进制文件」
- **AND** 「打开」仍可用

### Requirement: 窄屏与小高度

「改动」页 SHALL 在 80 / 64 / 56 / 48 / 40 / 24 列与不同高度下保持可读，MUST NOT 横向溢出。

- 文件行丢列顺序 SHALL 为 `来源 → 仓库列 → 路径尾截断`；
- 展开头部 `≥40` 列路径完整折行 + 动作一行，`<40` 列拆两行；复制在 `<64` 列用「复制」短文案；
- 展开时底部浮动窗口 SHALL 保留 3–5 行（`bodyRows < 16` 时 3 行）；
- 整页滚动，不按屏幕高度裁剪 diff；60k 存储上限除外。

#### Scenario: 40 列

- **WHEN** 面板宽度为 40 列
- **THEN** 文件行先丢来源、再丢仓库列
- **AND** 列表与展开头部都不横向溢出

#### Scenario: 小高度

- **WHEN** `bodyRows < 16`
- **THEN** 展开页仍可整页滚动看完整 diff
- **AND** 底部浮动窗口显示 3 行，所有文件仍可通过 `j` / `k` 与点击到达

### Requirement: 双语文案

`LANG=en*` 时，「改动」页新增的页签、摘要、页脚、空态与异常文案 SHALL 为英文；英文表 MUST NOT 含中文。

#### Scenario: 英文环境

- **WHEN** `LANG=en_US.UTF-8`
- **THEN** 页签显示 `Review`，空态显示 `No files changed in this session yet.`
- **AND** 英文表不含中文
