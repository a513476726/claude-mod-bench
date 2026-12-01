# Tasks

## 1. 主题地基（纯数据，先测后写）

- [x] 1.1 在 `types/index.d.ts` 增加 `ThemeId` / `SurfaceMode` / `StatusTone` / `ThemePalette` / `ThemeDefinition` / `ResolvedTheme` / `ThemeAtomState`，并在 `PluginState.bench` 增加 `theme`；验证：`tsc` 通过且未改动任何渲染。
- [x] 1.2 新增 `hooks/theme.test.tsx` 并写失败测试：未知主题回退 `lazygit-focus`、`56/55/40/24` 列外框与有效列宽、三主题状态列等宽、CJK/英文截断不超宽、`bodyRows=12` 最少 3 行；验证：测试先红。
- [x] 1.3 新增 `hooks/theme.ts`（`THEME_REGISTRY` / `THEME_LIST` / `DEFAULT_THEME_ID` / `resolveTheme` / `calcInnerCols` / `calcVisibleListRows`），且不 import `ui.tsx`；验证：`hooks/theme.test.tsx` 全绿，`tsc` 通过。
- [x] 1.4 在 `hooks/theme.test.tsx` 增加色板完整性测试：三主题 × 深/浅两套色板字段齐全、hex 合法、语义状态键齐全；验证：测试通过。
- [x] 1.5 在 `hooks/ui.tsx` 增加中英双语 4 格状态词表与 `statusWordOf(group, lang)`，英文为 `RUN / RDY / ERR / DONE / NONE`；验证：`hooks/ui.test.tsx` 断言中英均为 4 格。

## 2. 配置与状态接线

- [x] 2.1 在 `.claude-plugin/plugin.json` 的 `userConfig` 增加 `theme`（三 ID，默认 `lazygit-focus`）与 `surface`（`auto/dark/light`，默认 `dark`）；验证：`claude plugin validate .` 通过且 `editor` 行不变。
- [x] 2.2 在 `hooks/register.tsx` 增加 `theme` atom（`shape: 'theme-1'`）与 `session.start` 的 hydrate；验证：`tsc` 通过，类型与 `types/index.d.ts` 一致。
- [ ] 2.3 在 `hooks/register.tsx` 增加顶层 `function chooseTheme` / `chooseSurface`：乐观更新、`$.config.set` 写回、deny/异常回滚并 `flash`；验证：类型检查通过，行为测试在 7.3 由主题页点选覆盖成功与 deny 两条路径（测试引擎的顶层 `$` 无 `state`，不能在 register 层直接读 atom）。
- [x] 2.4 在 `hooks/strings.ts` 增加主题页与主题名双语文案（主题页标题、当前标记、写回失败、深浅极性）；验证：`hooks/strings.test.tsx` 通过且英文表无中文。

## 3. 规范前置门（必须在任何 UI 代码之前）

- [x] 3.1 重写 `docs/UI-SPEC.md` 的视觉部分为多主题规范：hex 只允许出现在 `hooks/theme.ts`、外框非卡片、背景块仅状态/选中、状态列 6 格、断点改为 age≥80 / repo≥64、安静页不画外框、`Code` diff 色不可主题化，并单列「允许偏差」记录 `▎`、24 列状态词、Diff 色；验证：文档条目与 `design.md` D10 一致。
- [x] 3.2 更新 `.claude/skills/bench-ui/SKILL.md`：移除「禁 hex / 禁背景 / 禁竖线」的方向 D 硬规则，改为「颜色只经主题令牌」「外框由主题决定」；验证：skill 内不再有与 `hooks/theme.ts` 冲突的禁令。
- [x] 3.3 增加最小渲染测试：`Box.borderStyle` 取 `single` / `round` 时引擎不抛错，且 `width=columns`、`paddingX=1` 时内容区实际可用宽度为 `columns − 4`；验证：测试通过；不支持则按 design D9 回退并更新 3.1。

## 4. 渲染原语

- [x] 4.1 在 `hooks/ui.tsx` 增加 `toneColor(theme, tone)` / `inkColor(theme, ink)` / `statusTexts(theme, group, lang)`，framed 为 `[进行]`、block 为 ` 进行 `，两者都 6 格；验证：`hooks/ui.test.tsx` 新断言通过。
- [x] 4.2 把 `tagWidth` 从 5 改为 6（≥40 列）并更新 `hooks/ui.test.tsx` 的「five cells」断言；验证：测试通过且列表列宽同步。
- [x] 4.3 在 `hooks/ui.tsx` 增加主题规则线/行/页签原语（`themeRuleOf`、`themeRowOf`、`framePropsOf`、`tabLabelOf`），V05 `[1]会话`、V09 `[会话]`、V08 `Text.underline`；验证：原语测试覆盖三主题与 24/40/56/80 列，无溢出。
- [x] 4.4 在 `hooks/theme.ts` 提供 `calcVisibleListRows(bodyRows, frameRows, railRows, branchRows)`，不接收固定 9/11 常数；验证：会话页 2 行轨道、变更页 3 行轨道、有框/无框各一组断言。

## 5. V05 接入（默认主题）

- [x] 5.1 `hooks/panes.tsx` 列表页接入外框与 `innerCols`：V05 ≥56 列画 `single` 外框，<56 列剥框；验证：渲染测试在 56/55/40/24 列断言外框与总宽 = `bodyColumns`。
- [x] 5.2 `hooks/panes.tsx` 用 `calcVisibleListRows` 替换固定行预算（变更页 3 行轨道、会话页 1–2 行）；验证：`bodyRows=12` 时列表仍 ≥3 行且分支轨道折叠。
- [x] 5.3 `hooks/panes.tsx` 的页签栏改为主题页签样式并保持 `1–4` 热键与 `tabRowCellsOf` 宽度预算；验证：页签宽度测试与点击测试通过。
- [x] 5.4 `hooks/panes.tsx` 状态轨道/列表行/选中行改用主题色与标记（V05 `>`、accent、可选 `bgSelected`），状态标签走状态组语义表；验证：V05 渲染断言状态列 6 格、选中标记与颜色，`待归档` 为 ready 色。
- [x] 5.5 `hooks/panes.tsx` 安静页（详情/下钻/全文/diff/文件）改用主题色但保持无页签、无轨道、无外框；验证：安静页渲染断言与返回按钮位置不变。
- [x] 5.6 `hooks/panes.tsx` 页脚、规则线与分支轨道改用主题结构色/字符；验证：V05 渲染断言整宽与 `+N` 状态色。
- [x] 5.7 重写 `hooks/ui.test.tsx` 的「a page is flat」为按主题断言（V05 有外框、V09 无外框）；验证：更新后的测试通过。

## 6. V09 / V08 接入与主题一致性

- [x] 6.1 V09：零外框、`[ ]` 页签、暖色色板、有效宽度等于 `bodyColumns`；验证：V09 渲染断言无左右竖框。
- [x] 6.2 V08：圆角外框、下划线页签、色块状态、选中底色；列对齐行使用安全标记 `>`（不用 `▎`）；验证：V08 渲染断言圆角、状态块 6 格、选中底色。
- [x] 6.3 新增跨主题一致性测试：同一页签、同一数据在 V05/V09/V08 下列位置等价（仅差外框 4 列）、状态词与下钻入口不变；验证：测试通过。
- [x] 6.4 窄屏与 ASCII 降级：三主题在 40/24 列不溢出；ASCII 模式下外框降级为 `+ - |`；验证：渲染测试通过。

## 7. 主题外观入口

- [x] 7.1 在 `hooks/items.ts` 增加 `more-theme`（`主题外观`），并在 `hooks/panes.tsx:739` 的 `moreRow.open()` 显式分派，避免误落到 `openEditor`；验证：`hooks/items.test.tsx` 通过，点 `more-theme` 不触发编辑器页。
- [x] 7.2 在 `hooks/panes.tsx` 增加 `themePage`（三主题 + 极性、当前项标记、返回）；验证：渲染测试覆盖空配置与三主题列表。
- [x] 7.3 在 `hooks/register.tsx` 接线 `openTheme` / `chooseTheme` / `chooseSurface`，主题切换即时生效；验证：交互测试点选后 atom 与配置更新，deny 时回滚。
- [x] 7.4 更新 `hooks/other.test.tsx` 中「更多页三个入口」断言为四个；验证：测试通过。

## 8. 文档回归

- [x] 8.1 更新 `docs/features/README.md`、`docs/features/more/README.md`（主题外观）；验证：时间线、入口数与实现一致。
- [x] 8.2 更新 `docs/tests/README.md` 与 `docs/tests/ui/README.md`（主题测试、条数）；验证：文档条数与实际测试文件一致。
- [x] 8.3 更新 `docs/panel-current-state.md` 的主题与配置现状；验证：文档不再声称面板只有单套视觉。

## 9. 验证

- [x] 9.1 三项验证：`npx -y -p typescript@5.6 tsc -p tsconfig.json` / `claude plugin test .` / `claude plugin validate .`；验证：三条命令实际输出全绿并贴出结果。
