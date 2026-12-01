# Design

## Context

现状与动机见 `proposal.md`。影响实现的关键事实：

- `hooks/panes.tsx`（2064 行）是唯一绘制入口 `drawPane`；它直接引用 `hooks/ui.tsx` 的 `INK` / `SP` / `STATUS_TAG`，并用引擎的 `ThemeKey`（`claude` / `warning` / `error` / `success` / `subtle`）着色。
- `hooks/items.ts` 为列表与详情输出 `Item.tone`（`Tone`），已经是语义键，不依赖具体颜色。
- `hooks/register.tsx`（1433 行）用 `atom()` 持有全部状态；`session.start` 读 `PluginOptions`，`$.config.set` 写回配置。
- `.claude-plugin/plugin.json` 的 `userConfig` 是唯一配置声明机制，字段用 `options` 数组与 `default`，不是 JSON Schema 的 `enum`。
- 引擎 `Color = ThemeKey | (string & {})`，接受 hex；`Box` / `Text` 支持 `backgroundColor`；`Box` 支持 `borderStyle` / `borderColor` / `paddingX`。`Code` 的语法高亮色由引擎决定，插件无法覆盖。
- 引擎没有终端明暗极性 API。
- 基线：`tsc` 0 错，`claude plugin test .` 220/220 通过，`claude plugin validate .` 通过（仅 icon 警告）。

## Goals / Non-Goals

**Goals:**

- 三套主题由一份纯数据注册表驱动，页面代码不出现主题 ID 分支与硬编码色值。
- 有框 / 无框、状态样式、页签样式、选中标记、缩进与列距全部来自主题解析结果。
- 主题与极性可在「更多 → 主题外观」即时切换并持久化，失败可回滚。
- 窄屏不溢出：有框主题 < 56 列剥框；高度预算随外框行同步扣减。
- 不改变任何既有导航、数据与只读契约。

**Non-Goals:**

- 不重写 `items.ts` 的下钻树与数据口径；仅让 tone 经过主题解析。
- 不追求三套主题的 diff 语法色自定义（引擎所有）。
- 不实现 `panel-close-control` / `session-file-review`。
- 不做主题热重载的文件监听；主题以配置为唯一来源。

## Decisions

### D1. 纯数据注册表 + 永不抛错的解析器

新增 `hooks/theme.ts`，导出 `THEME_REGISTRY`、`THEME_LIST`、`resolveTheme()`、`calcInnerCols()`、`calcVisibleListRows()`。`resolveTheme` 对 `null` / 未知名 / 损坏值回退 `DEFAULT_THEME_ID`，对 `bodyColumns` 做 `Math.max(24, …)` 夹取。

- 备选：把主题放在 `ui.tsx`。放弃——`ui.tsx` 会因依赖渲染类型无法在纯测试里独立验证；注册表要能被单测与 `items.ts` 安全引用。
- 备选：每套主题一个文件。放弃——三套主题共用一个类型与解析路径，未来新增第 N 套只需一个对象。

### D2. 语义 tone 作为唯一桥接，不把主题 ID 传入页面

保留 `items.ts` 的 `Tone` 键作为通用强调色，另加**状态组 → 主题状态键**的专用映射：

| 通用 Tone | 主题颜色 |
|---|---|
| `claude` | `accentPrimary` |
| `warning` | `status.running.fg` |
| `error` | `status.anomaly.fg` |
| `success` | `status.ready.fg` |
| `subtle` | `fgMuted` |

| 列表状态组 | 主题状态键 |
|---|---|
| `doing` | `running` |
| `ready` | `ready` |
| `broken` | `anomaly` |
| `archived` | `done` |
| `bare` | `muted` |

列表与状态轨道上的状态标签 MUST 用第二张表（语义状态键），不能用通用 `Tone` 推断；否则 `待归档` 会被画成「进行中」的黄色。通用 `Tone` 只用于会话类型、MCP 成功/失败、脏仓库 `+N` 等非状态组语义。

结构色映射：`INK.frame → borderSubtle`、`INK.muted → fgMuted`、`INK.body → fgPrimary`、`INK.accent → accentPrimary`。`drawPane` 每次绘制解析一次 `ResolvedTheme`，把颜色传给原语；`items.ts`、`panes.tsx` 的页面分支 MUST NOT 出现 `theme.id === '…'`。`theme.ts` MUST NOT import `ui.tsx`；tone/status 键定义在 `theme.ts` 或 `types`，由 `ui.tsx` 消费，避免循环依赖。

- 备选：让 `items.ts` 直接输出 hex。放弃——颜色属于渲染层，数据层输出颜色会让测试与导出逻辑耦合主题。

### D3. 外框用引擎 `Box.borderStyle`，不逐行手绘竖线

列表页根节点在有框主题下使用 `Box({ width: columns, borderStyle, borderColor, paddingX: 1 })`：边框 1 格 + 内边距 1 格 = 每侧 2 格，共 4 格，与规范 `innerCols = cols − 4` 一致；右边框由引擎对齐。V05 用 `single`，V08 用 `round`；V09 或 <56 列不设边框。

- 备选：规范示例的 `FrameRow` 逐行包左右竖线。放弃——每个 `Button plain` 都要重新包一层 Box，改动面大且易漏；引擎边框把对齐交给 Ink，风险和代码量都更低。
- 备选：手绘顶/底规则线。放弃——会和外框重复；顶部/底部由边框绘制，内部规则线仍由 `ruleOf(innerCols)` 绘制。

### D4. 安静页不画外框

详情、下钻、全文、diff、文件、主题页等安静页 MUST 保持无页签、无轨道、无外框；标题与 `BACK_ROOM` 的宽度按 `innerCols`（有框主题下也按剥框后的内容宽度，但安静页本身不画框）。理由：§1.1 的安静页铁律与 `BACK_ROOM` 预算；外框只在列表页出现。

### D5. 配置与状态：`userConfig` + `theme` atom

- `plugin.json` 的 `userConfig` 增加 `theme`（`options: ['lazygit-focus','gruvbox-warm','charm-crush']`，默认 `lazygit-focus`）与 `surface`（`options: ['auto','dark','light']`，默认 `dark`）。
- `register.tsx` 新增 `theme` atom，`shape: 'theme-1'`，值 `{ id, surface, error }`；`session.start` 用 `options.theme` / `options.surface` 经 `resolveTheme` 归一化后写入。
- 「更多 → 主题外观」的 `chooseTheme` 先乐观更新 atom，再 `$.config.set({ key: 'bench.theme', value })`；`deny` 或异常回滚 atom 并 `flash`。
- `surface = auto` 按 `dark` 解析；不引入环境探测。

- 备选：用 `$.config.get('bench.theme')` 读启动值。放弃——现有 `editor` 用 `options`，同一机制降低不一致；`$.config.set` 仍用于写回。

### D6. 「更多」第 4 项与主题页

`items.ts` 的 more 列表增加 `{ id: 'more-theme', name: '主题外观' }`；`state.path = ['theme']` 打开 `themePage()`：三行主题 + 一行极性，当前项用主题 accent 标记；点选即时生效。`PaneActions` 增加 `openTheme` / `chooseTheme` / `chooseSurface`。文案进 `strings.ts`，中英各一套，页脚键位仍为 `1–4`。

### D7. 高度预算按页面实际轨道计算

`ResolvedTheme` 只提供外框行数（有框 2、无框 0）。列表可见行由页面实际固定行计算：

```text
fixed = 页签 1 + 规则线 3 + railRows + 页脚 1 + frameRows
listRows = max(3, bodyRows − fixed − branchRows)
```

`railRows` 由页面给出（变更页 3、会话页 1–2、其他 1），不得使用主题里的固定 `9/11` 常数——评审确认固定常数会在会话页与变更页少算 1–2 行。`bodyRows ≤ 14` 时分支轨道折叠为 1 行摘要（规范 §3.1）。

### D8. 渲染原语与页面改造顺序

`ui.tsx` 增加接收 `ResolvedTheme` 的原语：`ruleOf(theme, columns)`、`rowOf(theme, …)`、`toneColor(theme, tone)`、`statusTexts(theme, label, tone)`、`tabBarOf(theme, …)`、`frameOf(theme, columns)` 等。`panes.tsx` 按页面逐块接入：页签栏 → 列表页骨架 → 状态轨道 → 列表行 → 页脚 → 分支轨道 → 安静页头/字段。

保持默认主题 V05 先落地；V09/V08 先保证能解析、再逐项验收差异。

### D9. 引擎硬约束的影响

- 无影响：`$` 顶层函数、静态 import、`hooks.json` 单入口、atom shape 规则。
- 有影响：
  - `Button plain` children 仍只放字符串与 `Text`；外框/背景由外层 `Box` 与 `Text.backgroundColor` 提供，不放进 Button 内部。
  - `Box.borderStyle` 的具体支持值需在第 1 步用最小渲染测试确认；不支持时回退为无框 + 手绘顶/底规则线（规范允许 ASCII 降级）。
  - Pane 内 `marginTop` 不生效；纵向留白仍用空 `Text` 与规则线。
  - `Code` 的 diff 颜色无法主题化，只由引擎决定；主题只控制其周围标记与状态色。
  - 所有宽度用 `cellsOf` / `padCells`，不使用字符串长度。

### D10. 外部规范内部冲突的取舍（评审确认）

外部规范有两处与自身红线或引擎能力冲突，落地时按下列取舍，并写入 `docs/UI-SPEC.md` 的「允许偏差」：

| 冲突 | 取舍 | 理由 |
|---|---|---|
| 规范 §2.3 要求 V08 选中标记为 `▎`（U+258E），但 §1.1 严禁 East Asian Ambiguous 字符参与列对齐；`▎` 正属该区 | V08 在**列对齐的列表行**统一用 `>`；`▎` 只允许出现在非列对齐的装饰位 | 宽度错位比主题原样更严重；§1.1 是硬红线 |
| 规范 §3 的 24 列表格把状态并进「变更名（状态着色）」，只有颜色单通道，违反 §1.1 的「明确状态词 + 语义色」双通道 | <40 列保留 1 字状态词（2 格）+ 状态色 | 告警必须双通道；24 列仍有 18 格给名称 |
| 规范 §4 要求 V08/V09 的 Diff 增删色随主题 | `Code` 的语法/diff 颜色由引擎决定，插件无法覆盖；主题只控制行首标记、`+N -N` 与状态色 | 引擎 `CodeProps` 明确「颜色是引擎的，不是插件的」 |
| 规范 §5.2 用 JSON Schema `enum`，本仓 `userConfig` 用 `options` | 按 `options` 声明，值仍是三个主题 ID | 引擎清单格式；`validate` 为准 |
| 规范 §3 的 `fixedChromeRows = 11/9` 与页面实际固定行不一致 | 按 D7 动态计算 | 固定常数会在 1–3 行轨道页面少算行数 |

### D11. 状态词双语与等宽

新增 4 格英文状态词表（`RUN ` / `RDY ` / `ERR ` / `DONE` / `NONE`、`WAIT` / `FAIL` 等），与中文 2 字（4 格）等宽；括号式与色块式都在两侧加 1 格，合计 6 格。状态词表放在 `ui.tsx` / `strings.ts`，页面不得自写。

### D12. 页签样式与引擎渲染

V08 的下划线直接用 `Text.underline`（引擎支持），不额外占行；V05 的 `[1]会话` 与 V09 的 `[会话]` 用文本自行拼装，选中页签不加 `hotkey`（避免引擎画成 `1:`），热键仍由 `1–4` 全局监听与页脚提示承担。

## Risks / Trade-offs

- [现有测试断言方向 D（如「无卡片边」「无左右竖线」）会失败] → 同步更新 `ui.test.tsx` / `other.test.tsx` / `interaction.test.tsx`，改为按主题断言；先改测试再改实现。
- [Box 边框吃掉 4 列导致窄屏溢出] → 严格用 `innerCols` 计算所有列宽；在 56/55/40/24 列各加渲染断言。
- [背景块过多导致终端花屏/对比不足] → 背景只用于状态块、选中行与画布；浅色/深色两套色板都来自规范给定的对比度。
- [主题解析写进绘制热路径造成性能退化] → 纯字典查找 O(1)，每次绘制一次，不写 atom、无 I/O。
- [在 2064 行 `panes.tsx` 中一次性替换所有颜色导致回归难定位] → 按页面分块改造，每块先加/改测试再改绘制，主题逐一验收。
- [配置写回失败被误认为已切换] → 乐观更新 + 失败回滚 + 页脚提示，测试覆盖 deny 分支。

## Migration Plan

1. 新增 `theme.ts` 与测试，不改变任何现有渲染；三项验证保持全绿。
2. 增加 `userConfig` 与 `theme` atom；默认值使现有行为等价于「V05 未接入渲染」。
3. 引入主题感知原语，逐页替换；V05 落地后再接入 V09/V08。
4. 主题页与配置写回接线。
5. 文档回归与三项验证。

回滚：删除主题配置即回退默认 V05；主题原子有 `shape` 标签，旧值被拒绝并重新 hydrate；不涉及数据迁移。若引擎不支持所需边框样式，退回「无框 + 顶/底规则线」并保留主题色板，不影响数据契约。

## Open Questions

无。`surface = auto` 按 `dark` 解析、diff 颜色由引擎决定、主题页不画外框均已在本设计内定案。
