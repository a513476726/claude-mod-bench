# Spec Delta

## ADDED Requirements

### Requirement: 审阅页骨架

面板 SHALL 支持「单页整页滚动 + 折叠展开 + 底部浮动窗口」的审阅页骨架，用于「改动」页。

- 收起时 SHALL 自上而下为：页签 → 整宽规则线 → 摘要行 → 整宽规则线 → 全部文件行 → 整宽规则线 → 页脚 → 分支轨道；
- 展开时 SHALL 为：页签 → 规则线 → 完整路径（折行）→ 读法/计数/动作 → 规则线 → 完整 diff（整页滚动）→ 规则线 → 页脚；底部 SHALL 浮出 3–5 行文件窗口；
- 整页 MUST 只有一个滚动条，MUST NOT 用固定高度内容区裁剪 diff；
- 审阅页 MUST NOT 使用卡片、左右竖线或左右分栏；
- 页面宽度 MUST 等于 `bodyColumns`；MUST NOT 横向溢出；
- 浮动窗口 MUST 固定在视口底部，覆盖区通过页尾留白保证最后一行可滚出。

#### Scenario: 审阅页整页滚动

- **WHEN** 面板 `bodyRows` 为 24，本次会话有 10 个改动文件
- **THEN** 收起时 10 行全部可滚动到达
- **AND** 展开一个文件后可滚动看完整 diff，底部浮动窗口仍可见

#### Scenario: 24 列审阅页

- **WHEN** 面板宽度为 24 列
- **THEN** 文件行先丢来源、再丢仓库列，路径尾截断
- **AND** 列表与展开头部都不横向溢出

## RENAMED Requirements

- FROM: `### Requirement: 面板提供四个页签`
- TO: `### Requirement: 面板提供五个页签`

## MODIFIED Requirements

### Requirement: 面板提供五个页签

面板 SHALL 提供五个顶层页签：`会话`、`改动`、`变更`、`代理`、`更多`，热键分别为 `1`–`5`。

- 页签栏 SHALL 只显示这五个页签，MUST NOT 出现 `MCP` 或 `提示音` 顶层页签；
- 页脚 SHALL 显示 `1–5 页签`；
- 从旧版本的 `tab` 值恢复时 SHALL 迁移：`openspec → 变更`、`mcp → 会话`（并打开 MCP 入口）、`sounds / other → 更多`；`review` 保持为 `改动`；
- `<48` 列未选中页签 SHALL 只显示短名且相邻无空格；`48–63` 列 SHALL 为 `plain` 主题标签；`≥64` 列 SHALL 用引擎括号 + 热键；
- 代理页在迭代 4 之前 SHALL 显示空态「本会话还没有子代理。」，不得伪造数据。

#### Scenario: 打开面板

- **WHEN** 用户打开面板
- **THEN** 页签栏为 `会话 / 改动 / 变更 / 代理 / 更多`
- **AND** 页脚为 `1–5 页签`

#### Scenario: 按旧热键恢复

- **WHEN** 上一次会话停在 `mcp` 页签
- **THEN** 本次打开面板落在「会话」页的 MCP 入口
- **AND** 不出现已删除的 `MCP` 顶层页签

#### Scenario: 代理空态

- **WHEN** 用户按 `4` 进入代理页且本会话没有子代理
- **THEN** 页面显示「本会话还没有子代理。」
- **AND** 不显示任何伪造的代理行
