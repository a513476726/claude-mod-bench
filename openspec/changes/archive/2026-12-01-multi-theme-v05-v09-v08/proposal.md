# Proposal

## Why

面板当前只有一套「方向 D」视觉：无外框、灰阶结构、颜色只落在状态标签，且 UI 规范明文禁止 hex 与 `backgroundColor`。这套风格对长时间审阅 diff、追求 Git 肌肉记忆或偏好现代柔彩的用户都不理想，而用户已经给出完整的三主题取色与结构规范（`UI-SPEC-MULTI-THEME-V05-V09-V08.md`）。引擎的 `Color` 类型明确接受任意 hex 与命名色，`Text` / `Box` 支持 `backgroundColor`，技术上已具备落地条件。

不改的话，面板只能继续绑定单一视觉方向；未来每加一套主题都要改遍 `panes.tsx`，且窄屏与列对齐没有经过多主题验证，风险会随主题数量累积。

## What Changes

- 新增三套内置主题，语义与数据契约完全一致，只改视觉 Token 与结构字符：
  - `lazygit-focus`（V05 · Lazygit 焦框，默认）：直角外框 `┌─┐│└─┘`、翡翠绿焦点、`[1]会话` 页签、块状状态；
  - `gruvbox-warm`（V09 · Gruvbox 复古护眼）：零外框通栏、暖橙主焦、`[会话]` 夹括号页签；
  - `charm-crush`（V08 · Charm 柔彩编排）：圆角外框 `╭─╮│╰─╯`、柔紫主焦、下划线页签、色块状态。
- 新增 `hooks/theme.ts`：纯数据 `THEME_REGISTRY`、永不抛错的 `resolveTheme()`、终端色深/ASCII 降级、`calcInnerCols()` 与 `calcVisibleListRows()` 高度预算。
- `hooks/ui.tsx` 升级为唯一渲染原语库：`FrameRow`、`RuleLine`、`TabBar`、`StatusBadge`、`ActionBtn`、`QuietHeader` 等，全部读取 `ResolvedTheme`；页面只传语义字段（`tone: 'anomaly'`），不得出现 `theme.id === ...` 分支。
- `.claude-plugin/plugin.json` 的 `userConfig` 新增 `theme`（枚举三 ID，默认 `lazygit-focus`）与 `surface`（`auto / dark / light`，默认 `dark`）；`hooks/register.tsx` 新增 `theme` atom（递增 `shape`）、启动读取与「更多 → 主题外观」写回。
- 「更多」入口新增第 4 项「主题外观」：列出三套主题 + 深浅极性切换，点选即时生效；组织策略锁定或写回失败时回滚并在页脚说明。
- 响应式：有框主题在 `bodyColumns < 56` 时强制剥离左右竖框；状态列在 `[进行]`（6 cells）与 ` 进行 `（6 cells）之间等宽切换；高度预算随固定行变化同步扣减。
- **BREAKING（视觉契约）**：`docs/UI-SPEC.md` 从「方向 D、禁 hex、禁背景块、禁左右竖线」改为「多主题、允许 hex/背景块/外框」；`panel-layout` 中「不使用卡片、左右竖线与背景块」的要求改为「按当前主题解析」。
- 不改变页签顺序、`1–4` / `b` 键位、六大会话统计下钻路径、只读边界与空态口径。

## Capabilities

### New Capabilities

- `theme-appearance`: 三套主题的注册与解析、默认与回退、深浅极性、主题切换入口与持久化、窄屏外框折叠、跨主题不可变契约（键位、路径、只读、空态）与 ASCII/色深降级。

### Modified Capabilities

- `panel-layout`: 页面骨架、规则线、页签样式、状态标签、选中行与分支轨道的「灰阶/无外框/无背景块」要求改为「由当前主题解析」；新增跨主题统一的不变量（页签顺序、状态词、列宽等价、安静详情页铁律）。
- `first-run`: 「更多页始终显示三个入口」改为四个入口，新增「主题外观」及其双语名称；主题缺失/损坏时仍显示合法默认，不出现空白入口。

## Impact

- 代码：新增 `hooks/theme.ts`；改造 `hooks/ui.tsx`（渲染原语）、`hooks/panes.tsx`（列表/详情/轨道/页签使用主题原语）、`hooks/items.ts`（行与详情只输出语义 tone）、`hooks/register.tsx`（theme atom、配置读取/写回、主题页动作）、`hooks/strings.ts`（主题页与关闭类文案的双语）；`types/index.d.ts`（`ThemeId`、`SurfaceMode`、`ThemeDefinition`、`ThemeAtomState` 与 `PluginState`）。
- 配置：`.claude-plugin/plugin.json` 的 `userConfig` 新增 `theme` / `surface`，沿用现有 `editor` 的同一套机制（`options` 枚举 + 默认值）。
- 测试：新增 `hooks/theme.test.tsx`（容错回退、窄屏去框、状态列等宽、CJK 截断、高度预算）；更新 `hooks/ui.test.tsx`、`hooks/other.test.tsx`、`hooks/interaction.test.tsx` 中与颜色/骨架/页签宽度相关的断言。
- 文档：`docs/UI-SPEC.md` 升级为多主题规范（保留 §1 引擎约束与 §2.4 审阅页骨架）；`docs/features/`、`docs/tests/` 按回归规则更新；`docs/panel-current-state.md` 标注多主题后的现状。
- 兼容性：旧 `theme` 值（`null` / 未知名 / 已下线主题）静默回退 `lazygit-focus`；`themeAtom.shape` 递增；旧 `view` 值不受影响。引擎的 `Code` 组件颜色由引擎自身决定，diff 语法色不随主题改变（只影响行内标记与状态色）。

## Non-goals

- 不实现 `panel-close-control` 与 `session-file-review` 两个独立提案；本变更只保证主题架构能为它们的后续落地提供统一的取色与骨架原语。
- 不改引擎绘制的右上角关闭标记、`Esc` / `ctrl+x x` 行为。
- 不新增页签、不改 `1–4` 热键、不改六项统计下钻路径。
- 不引入新字体、网页式动效或 emoji；不改变中英双语键集的结构。
- 不做终端背景色的自动探测：`surface = auto` 在无可信信号时按 `dark` 解析，并在规范中写明。
