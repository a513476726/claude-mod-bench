---
title: 改动审阅 - 会话改动审阅-测试计划
spec: docs/ai-features/开发者工作台/改动审阅/会话改动审阅/feat-change-review-session-file-review-20261202.md
owner: zhongzhiguo
updated: 2026-12-02
status: draft
---

# 改动审阅 - 会话改动审阅 · 测试计划

---

## 1. 自动化对照

测试文件：`hooks/review.test.tsx`（11 条纯逻辑与读取）、`hooks/review-page.test.tsx`（19 条事件/渲染/交互）、`hooks/ui.test.tsx`（位置提示 2 条）。

| 验收编号 | 自动化 | 对应用例 | 状态 |
| --- | --- | --- | --- |
| AC-01 写入文件进入列表 | `hooks/review-page.test.tsx` | a successful write joins 改动 and its diff is drawn | 已覆盖 |
| AC-02 同文件合并 | `hooks/review.test.tsx` / `review-page` | writes to one path merge into one row… / a successful write… | 已覆盖（纯逻辑 + 渲染） |
| AC-03 子代理写入标「子」 | `hooks/review-page.test.tsx` | a subagent write counts and is marked 子 | 已覆盖 |
| AC-04 回退后行消失 | `hooks/review-page.test.tsx` | a file put back to HEAD leaves the list on the next refresh | 已覆盖 |
| AC-05 工作区外 | `hooks/review-page.test.tsx` | outside, binary and unread files… / 打开 opens a workspace-outside file… | 已覆盖 |
| AC-06 点行展开完整 diff | `hooks/review-page.test.tsx` | a successful write… / collapsing returns to the whole list | 已覆盖 |
| AC-07 j/k 与浮窗切换 | `hooks/review-page.test.tsx` | j and k switch files, and a click selects one | 已覆盖 |
| AC-08 b / 收起回列表 | `hooks/review-page.test.tsx` | collapsing returns to the whole list | 已覆盖 |
| AC-09 滚到底部 M/M | `hooks/ui.test.tsx` | the position hint compacts to the width and reaches M/M at the bottom / a line window clamps at both ends and counts a header above the block | 已覆盖（纯逻辑；review-page 只顺带断言顶部位置串，真实滚动观感待人工） |
| AC-10 变更 / 整个文件 | `hooks/review-page.test.tsx` | 变更 / 整个文件 switch the reading… | 已覆盖 |
| AC-11 回合落在列表 | `hooks/review-page.test.tsx` | a turn ends on 改动… | 已覆盖 |
| AC-12 隐藏面板只存状态 | `hooks/review-page.test.tsx` | a hidden pane only stores 改动… | 已覆盖 |
| AC-13 子代理回合不切页 | `hooks/review-page.test.tsx` | a subagent turn does not pull the pane to 改动 | 已覆盖 |
| AC-14 二进制 | `hooks/review-page.test.tsx` | outside, binary and unread files… | 已覆盖 |
| AC-15 读不到 | `hooks/review-page.test.tsx` | outside, binary and unread files… | 已覆盖 |
| AC-16 空态 | `hooks/review-page.test.tsx` | a refused write leaves the page empty | 已覆盖 |
| AC-17 24–80 列不溢出 | `hooks/review-page.test.tsx` | 24 through 80 columns keep the path and its two actions | 已覆盖（渲染树，非像素） |
| AC-18 英文文案 | `hooks/review-page.test.tsx` / `strings.test.tsx` | an English session says the review words in English / the English table carries no Chinese | 已覆盖 |
| AC-19 三主题一致性 | `hooks/theme.test.tsx` / `ui.test.tsx` | every theme carries both palettes with every colour field / the status badge is six cells in every theme and both languages | 部分覆盖：页面只用语义令牌，真实观感待人工 |
| AC-20 完整 diff 不裁剪 | `hooks/review-page.test.tsx` | a long diff is drawn whole, not clipped | 已覆盖 |
| AC-21 复制路径 | `hooks/review-page.test.tsx` | copy path puts the absolute path on the clipboard | 已覆盖 |
| AC-22 打开 | `hooks/review-page.test.tsx` | 打开 opens the selected file in the pane when the editor is 终端内 / 打开 opens a workspace-outside file in the pane | 部分覆盖：终端内与工作区外已覆盖，其它编辑器命令行未断言 |

P0 全部有自动化或纯逻辑覆盖；AC-09 的纯逻辑覆盖了「底部夹紧」，真实滚动位置需手工确认。

---

## 2. 手工验证步骤

1. 重开 Claude Code（插件启动时加载），进任意会话，让模型修改 2–3 个文件。
2. 输入 `/panel`，按 `2` 进「改动」：确认所有文件行可上下滚动，最近写入行带 `>` 并加粗。
3. 点一行：确认路径完整折行、完整 diff 出现、没有「… 还有 N 行」；滚到底部，浮窗位置提示从 `第 k/M 行` 变为 `M/M`。
4. 用 `j` / `k` 或点底部浮窗切换文件；按 `b` 或点「收起」回列表。
5. 面板关闭后结束一轮，再 `/panel`：确认落在文件列表，本轮文件高亮、不自动展开。
6. 24 / 40 / 64 / 80 列各看一次：24 列展开头部路径按宽度折行、动作另起一行，仍能看到路径、打开、复制；浮窗仍可用。
7. V05 / V09 / V08 三主题 + 深浅极性各看一次：选中行、`+N/-N`、`子`、规则线与主题一致，无错位。
8. 二进制、读不到、工作区外文件各展开一次：说明正确，仍可「打开」。

---

## 3. 未覆盖说明

- **真实点击、`j`/`k` 热键与浮窗绝对定位**：测试按元素 key 触发；浮窗在终端里的实际贴底位置、遮挡与主题外框对齐需要人工确认。
- **其它编辑器的命令行**：终端内与工作区外分支已测；`vscode` 等只验证到 `editorCommand` 的纯逻辑。
- **极大 diff 的滚动手感**：完整 diff 不裁剪，接近 60k 上限时的绘制与滚动性能需人工确认。
- **三主题像素观感**：只断言语义令牌与文本，不读终端颜色。
