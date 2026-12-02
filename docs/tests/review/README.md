# 改动 · 测试

对应功能文档：[features/review](../../features/review/README.md)

共同文件：`hooks/review.test.tsx`（11 条：纯逻辑与读取）、`hooks/review-page.test.tsx`（19 条：事件、渲染与交互）。

## 怎么跑

```bash
claude plugin test .   # 全部
```

## 纯逻辑与读取（`hooks/review.test.tsx`，11 条）

| 测试 | 验的是什么 |
|---|---|
| only the four file-writing tools are kept | `Edit` / `Write` / `MultiEdit` / `NotebookEdit` 计入；`Read` / `Bash` / `Grep` / MCP 工具不计入 |
| a write tool names a file through file_path or notebook_path | `file_path` 与 `notebook_path` 都能取到；空值与无路径工具返回 undefined |
| a tool path is resolved against the session folder before it is matched | 相对路径按会话目录补全，`..` 归一化；绝对路径原样 |
| writes to one path merge into one row, latest time and both sources | 同路径合并：时间取最新、次数累加、主/子来源都记录 |
| the edit list stops at 200 paths, dropping the oldest | 超过 200 个路径时丢最旧，保留最新 |
| the latest write at or after a turn start is the one to select | 本轮起点之后最新写入；没有则 undefined |
| review rows drop files with no diff, and keep new, binary, unread and outside ones | 无 diff 过滤；新文件/二进制/读不到/工作区外保留；按时间倒序并映射来源 |
| a five-row window follows the selection and never loses a file | 浮动窗口 index 0/5/9 的起点与可见行 |
| counts come from numstat, with untracked files counted by reading them | numstat 的修改/二进制；未跟踪按实际行数计 `+N -0` |
| one file reads its diff and its whole text together | `readOneDiffOf` 同时给 diff、全文、增删数 |
| opening a path in the terminal reads it; an editor gets the command | 终端内走 `readTextOf`；vscode 走 `code <path>` |

## 事件与渲染（`hooks/review-page.test.tsx`，19 条）

| 测试 | 验的是什么 |
|---|---|
| a successful write joins 改动 and its diff is drawn | 写入后列表出现文件；点行展开出完整 diff；摘要与页脚正确 |
| a subagent write counts and is marked 子 | 子代理写入计入，行上标 `子` |
| a file put back to HEAD leaves the list on the next refresh | 写回 HEAD 后下一次刷新行消失 |
| a refused write leaves the page empty | 被拒绝的写入不计入，页面显示空态 |
| a turn ends on 改动, selects this round’s file, and keeps it next round | 回合结束落在文件列表并高亮本轮文件；下一轮保留选中、不自动展开 |
| a hidden pane only stores 改动; the next open lands there | 面板不可见时只写状态，下次打开落在文件列表 |
| j and k switch files, and a click selects one | 展开后 `j`/`k` 与浮动窗口行切换文件，内容同步；按钮带 `hotkey` |
| collapsing returns to the whole list | 点「收起」回到完整列表，diff 消失 |
| 变更 / 整个文件 switch the reading without leaving the page | 读法切换只换 Code 内容，不离开本页 |
| outside, binary and unread files say what they are and keep 打开 | 工作区外/二进制/读不到各自的说明；浮动窗口可切换到它们 |
| a long diff is drawn whole, not clipped | 40 行 diff 全部交给 Code，不再出现「还有 N 行」 |
| a short page keeps the content and names the file in the footer | 小高度收起页仍列出全部文件；展开页脚显示「文件 i/N」 |
| 打开 opens the selected file in the pane when the editor is 终端内 | 终端内「打开」进面板文件页显示全文 |
| copy path puts the absolute path on the clipboard | 「复制」发绝对路径并页脚提示 |
| a subagent turn does not pull the pane to 改动 | 子代理 `turn.complete` 不切页 |
| 打开 opens a workspace-outside file in the pane | 工作区外文件的「打开」同样进面板文件页 |
| an English session says the review words in English | 英文环境下空态与页脚键位为英文，不出现本页中文 |
| 24 through 80 columns keep the path and its two actions | 24/40/64/80 列展开头部仍有路径、打开、复制 |
| a stored review tab survives the view migration | 旧 `view.tab = 'review'` 原样保留 |

## 没覆盖的

- **真实终端点击、`j`/`k` 热键与浮动窗口定位**：测试按元素 key 触发，绝对定位的观感与真实焦点仍需人工在 `/panel` 里点一遍。
- **真实 git 仓库的 rename / 非 ASCII 路径**：读取层有单测，未在真实工作区逐仓库比对。
- **超长 diff 的引擎渲染性能**：完整 diff 不再裁剪，极大文件（接近 60k）在真实终端的滚动手感需人工确认。
