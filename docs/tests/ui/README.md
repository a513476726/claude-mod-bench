# 界面构件 · 测试

对应功能文档：[features/README](../../features/README.md)、[UI 规范](../../UI-SPEC.md)

共同文件：`hooks/ui.test.tsx`（18 条）、`hooks/theme.test.tsx`（10 条：主题解析与回退）、`hooks/items.test.tsx`（其中 4 条预算辅助）、`hooks/format.test.tsx`（3 条：K/M 与 CTX 格式化）

第 5 个页签「改动」的构件测试（行、窗口滚动、窄屏、空态、复制）见 [tests/review](../review/README.md)。

## 怎么跑

```bash
claude plugin test .   # 全部
```

## 覆盖的测试

| 测试 | 验的是什么 |
|---|---|
| a rule and a flat row are exactly the page width | `ruleOf` 与 `rowOf` 在 24/40/80 列下输出恒为整页宽度，不因内容变短 |
| the status table has one word and one colour per state | 五种状态各有一个全称、2 字标签、1 字标签与唯一颜色；没有重复状态 |
| the status column is six cells at normal widths and two at narrow ones | `tagWidth` 在 ≥40 列给 6 格、<40 列给 2 格；窄屏用 1 字 |
| the footer keeps the right hint on the right edge | 页脚右侧提示贴齐页面右缘；文案过长时丢弃右侧提示而不是溢出 |
| a page title keeps every character and leaves the back room on its first row | 详情标题按宽度折行、保留全部字符，第一行右侧留出返回按钮的 10 格 |
| wrapName breaks at hyphens before it breaks a word | 长变更名优先在连字符处折行，整词不硬切 |
| a list shares one set of columns and one fill column at the end | 列表列定义只有一个 Fill 列且必须最后；各行宽度一致 |
| a column that does not fit is cut, not pushed into the next | 超宽单元格被截断，不会挤进下一列 |
| a framed page draws its frame and rules to the inner width | V05 默认主题在 80 列下由引擎画直角框，内部规则线 76 格 |
| a framed theme collapses its frame below 56 columns | V05 在 56 列有框、有效宽 52；55/40/24 列剥框、有效宽等于终端宽 |
| the status word is four cells in both languages | 中英状态词都 4 格；`待归档` 映射 ready 而非 running |
| the theme primitives map tones, rules, tabs and frames | tone/结构色映射、规则线宽度、三种页签文本、单/圆角外框参数 |
| the status badge is six cells in every theme and both languages | framed `[进行]` 与 block ` 进行 ` 都是 6 格 |
| width counts emoji and CJK as two cells, and selectors as none | 显示宽度按 UAX #11 计算：中文/emoji 2 格，选择符 0 格 |
| a stored value stops at its cap and says why | 超长值按上限截断，截断标记计入上限，不只留裸 `…` |
| a list window leaves a row for the notice, and never slices negative | 列表窗口为「还有 N」提示留一行，任何尺寸下都不切出负数 |
| the position hint compacts to the width and reaches M/M at the bottom | 滚动提示按宽度收缩；N 是视口最后一行，滚到底部为 `M/M` |
| a line window clamps at both ends and counts a header above the block | `lineWindowOf` 在顶部/底部夹紧；负偏移（头部在上方）让可见行数变少 |
| wrapKeep keeps every character and the leading whitespace | 200 字无空格行、4 空格缩进与标题续行都不丢字符 |
| a token count takes the unit its size earns, floored | `kmOf`：`850` / `999` / `1K` / `999K` / `1.0M` / `25.2M`，全部向下取整 |
| the context percentage floors, and colours at 70 and 90 | `ctxOf`：62% / 69% 灰，70% warning，90% error，103% 照写 |
| a context with no reading says so, and never reads as zero | `tokens` 缺失或 `window` 为 0 时返回 `—`，不返回 `0%` |

`hooks/items.test.tsx` 的 4 条 `takeRows` 预算辅助：串行上限、单条超长、行数预算、折行计数；它们保证详情/下钻按显示预算取内容，而不是按固定条数硬截。

## 主题（`hooks/theme.test.tsx`，10 条）

| 测试 | 验的是什么 |
|---|---|
| an unknown, missing or corrupt theme falls back to the default | 未知/空/损坏 ID 都回退 `lazygit-focus`，不抛错 |
| only light is light; every other surface reads dark | 只有 `light` 用浅色板；`auto`/缺失/怪值按深色 |
| a framed theme keeps its frame at 56 and drops it below 56 | V05/V08 在 56 列有框、有效宽 52；55/40/24 剥框、有效宽=终端宽 |
| the frameless theme never draws a frame and keeps every column | V09 在 24/40/56/80/120 列都无框、有效宽=终端宽 |
| the status badge is six cells in every theme and both languages | 三主题 framed/block 都是 6 格 |
| a clipped mixed CJK row never exceeds the inner width | 中英混合长串截断后严格 ≤ 有效宽 |
| the height budget keeps three rows and counts the frame and the rails | 12 行时仍 ≥3 行；外框 2 行、3 条规则线与轨道都计入 |
| every theme carries both palettes with every colour field | 三主题 × 深浅两套色板字段齐全且为合法 hex |
| ASCII falls back to safe structure and a rounded frame can be squared | `asciiOnly` 降级为 `+ - \|`；`noRoundedCorners` 把圆角改直角 |
| the three themes differ only by the frame width, not by badge or marker | 80 列下 V05/V08 有效宽 76、V09 为 80；徽标与选中标记一致 |

## 没覆盖的

- **真实终端渲染**：测试只能检查自绘文本宽度与引擎绘制树，最终字形与颜色仍要人眼复核（`/panel` 在 24/40/56/80/110 列、深浅两套主题逐页看）。
- **选中行底色**：主题提供了 `bgSelected`，但当前实现只用选中标记 + bold，未铺整行底色。
- **V08 未选中页签**：为保住 `1–5` 热键，未选中页签由引擎画成 `[ 标签 ]`；下划线只落在当前页签。
